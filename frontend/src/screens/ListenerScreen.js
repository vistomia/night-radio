import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { EqualizerBars, ErrorState, LoadingState } from "../components";
import useAuth from "../hooks/useAuth";
import { getStreamUrl } from "../services/api";
import audioService from "../services/audioService";
import queueService from "../services/queueService";
import requestService from "../services/requestService";
import colors from "../theme/colors";
import {
  formatDuration,
  getAudioThumbnail,
  getInitials,
} from "../utils/formatters";

const REQUEST_STATUS_STYLES = {
  active: {
    label: "Aprovado",
    barColor: colors.success,
    pillBg: "rgba(22, 163, 74, 0.16)",
    pillText: "#22C55E",
  },
  rejected: {
    label: "Rejeitado",
    barColor: colors.danger,
    pillBg: "rgba(220, 38, 38, 0.16)",
    pillText: "#EF4444",
  },
  pending: {
    label: "Aguardando",
    barColor: "#52525B",
    pillBg: "rgba(113, 113, 122, 0.16)",
    pillText: "#71717A",
  },
  inactive: {
    label: "Inativo",
    barColor: "#52525B",
    pillBg: "rgba(113, 113, 122, 0.14)",
    pillText: "#71717A",
  },
};

export function ListenerScreen({ navigation }) {
  const { user, isAuthenticated, apiUrl } = useAuth();
  const isFocused = useIsFocused();

  const [playerStatus, setPlayerStatus] = useState(null);
  const [currentPlayout, setCurrentPlayout] = useState(null);
  const [upNext, setUpNext] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [myRequests, setMyRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const lastTrackIdRef = useRef(null);

  // Estado do player de stream HLS (/stream/stream.m3u8)
  const webAudioRef = useRef(null);
  const [isListeningStream, setIsListeningStream] = useState(false);
  const [streamFeedback, setStreamFeedback] = useState(null);

  // Modal de envio de pedido (POST /audios)
  const [requestModalVisible, setRequestModalVisible] = useState(false);
  const [selectedTitle, setSelectedTitle] = useState("");
  const [requestUrl, setRequestUrl] = useState("");
  const [requestMessage, setRequestMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitFeedback, setSubmitFeedback] = useState(null);

  const loadListenerData = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) {
        setLoading(true);
      }
      setError(null);

      try {
        const [statusResult, currentResult, queueResult, audiosResult] =
          await Promise.allSettled([
            queueService.getPlayerStatus(),
            queueService.getCurrentPlayout(),
            queueService.getQueue(),
            audioService.getAudios(),
          ]);

        const anySuccess =
          statusResult.status === "fulfilled" ||
          audiosResult.status === "fulfilled" ||
          queueResult.status === "fulfilled";

        if (!anySuccess) {
          throw (
            statusResult.reason ||
            audiosResult.reason ||
            new Error("Não foi possível conectar ao servidor.")
          );
        }

        const statusData =
          statusResult.status === "fulfilled" ? statusResult.value : null;
        setPlayerStatus(statusData);

        const activeItem =
          statusData?.announcement ||
          statusData?.current ||
          (currentResult.status === "fulfilled" ? currentResult.value : null);
        setCurrentPlayout(activeItem || null);

        if (queueResult.status === "fulfilled") {
          setUpNext(
            queueResult.value
              .filter((item) => item.status === "not_played")
              .slice(0, 4)
          );
        } else {
          setUpNext([]);
        }

        if (audiosResult.status === "fulfilled") {
          const activeAudios = audiosResult.value.filter(
            (item) => item.status === "active"
          );
          setCatalog(activeAudios);
        } else {
          setCatalog([]);
        }

        if (user?.id) {
          try {
            const requests = await requestService.getUserRequests(user.id);
            setMyRequests([...requests].reverse());
          } catch {
            setMyRequests([]);
          }
        } else {
          setMyRequests([]);
        }
      } catch (err) {
        setError(err?.message || "Não foi possível sincronizar com a rádio.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user?.id]
  );

  useEffect(() => {
    if (isFocused) {
      loadListenerData({ silent: !loading });
    }
  }, [isFocused, apiUrl, loadListenerData]);

  // Atualização em tempo real enquanto a tela está em foco
  useEffect(() => {
    if (!isFocused) return undefined;
    const interval = setInterval(() => {
      loadListenerData({ silent: true });
    }, 5000);
    return () => clearInterval(interval);
  }, [isFocused, loadListenerData]);

  // Contador visual de progresso sincronizado com a faixa atual
  const activeTrackKey = currentPlayout
    ? `${currentPlayout.id}-${currentPlayout.audio?.id || 0}`
    : null;
  const totalDuration =
    currentPlayout?.duration_seconds ||
    currentPlayout?.audio?.duration_seconds ||
    0;
  const isActivelyPlaying =
    Boolean(currentPlayout) &&
    (playerStatus?.announcing || playerStatus?.state === "playing");

  useEffect(() => {
    if (activeTrackKey !== lastTrackIdRef.current) {
      lastTrackIdRef.current = activeTrackKey;
      setElapsedSeconds(0);
    }
  }, [activeTrackKey]);

  useEffect(() => {
    if (!isActivelyPlaying || totalDuration <= 0) return undefined;
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => (prev < totalDuration ? prev + 1 : totalDuration));
    }, 1000);
    return () => clearInterval(timer);
  }, [isActivelyPlaying, totalDuration]);

  // Cleanup do stream web ao desmontar
  useEffect(() => {
    return () => {
      if (webAudioRef.current) {
        try {
          webAudioRef.current.pause();
          webAudioRef.current.src = "";
        } catch {}
        webAudioRef.current = null;
      }
    };
  }, []);

  const handleToggleStream = async () => {
    setStreamFeedback(null);
    const fullUrl = getStreamUrl(playerStatus?.streamUrl || "/stream/stream.m3u8");

    if (Platform.OS === "web" && typeof window !== "undefined" && window.Audio) {
      if (isListeningStream && webAudioRef.current) {
        webAudioRef.current.pause();
        webAudioRef.current.src = "";
        webAudioRef.current = null;
        setIsListeningStream(false);
        return;
      }

      try {
        const audioEl = new window.Audio(fullUrl);
        audioEl.crossOrigin = "anonymous";
        audioEl.onended = () => setIsListeningStream(false);
        audioEl.onerror = () => {
          setIsListeningStream(false);
          setStreamFeedback(
            "Stream HLS indisponível neste navegador ou transmissão ainda não iniciada pelo DJ."
          );
        };
        webAudioRef.current = audioEl;
        await audioEl.play();
        setIsListeningStream(true);
      } catch {
        setIsListeningStream(false);
        setStreamFeedback(
          `Não foi possível reproduzir direto no navegador. URL do stream: ${fullUrl}`
        );
      }
      return;
    }

    try {
      const supported = await Linking.canOpenURL(fullUrl);
      if (supported) {
        await Linking.openURL(fullUrl);
      } else {
        setStreamFeedback(`Stream ao vivo: ${fullUrl}`);
      }
    } catch {
      setStreamFeedback(`Stream ao vivo: ${fullUrl}`);
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    loadListenerData({ silent: true });
  };

  const filteredCatalog = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) {
      return catalog;
    }
    return catalog.filter(
      (item) =>
        (item.title || "").toLowerCase().includes(query) ||
        (item.creator || "").toLowerCase().includes(query) ||
        (item.from_url || "").toLowerCase().includes(query)
    );
  }, [catalog, searchQuery]);

  const isQueryUrl = /^https?:\/\/.+/i.test(searchQuery.trim());

  const openRequestModal = ({ title = "", url = "" } = {}) => {
    setSelectedTitle(title);
    setRequestUrl(url);
    setRequestMessage("");
    setSubmitFeedback(null);
    setRequestModalVisible(true);
  };

  const closeRequestModal = () => {
    setRequestModalVisible(false);
    setSubmitFeedback(null);
  };

  const handleSubmitRequest = async () => {
    setSubmitFeedback(null);

    if (!isAuthenticated) {
      setSubmitFeedback({
        type: "error",
        text: "Entre com sua conta para enviar pedidos de música.",
      });
      return;
    }

    const trimmedUrl = requestUrl.trim();

    if (!/^https?:\/\/.+/i.test(trimmedUrl)) {
      setSubmitFeedback({
        type: "error",
        text: "Informe uma URL válida começando com http:// ou https://.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const created = await requestService.createRequest({
        from_url: trimmedUrl,
        message: requestMessage.trim(),
      });

      if (created) {
        setMyRequests((prev) => [created, ...prev]);
      }

      setRequestModalVisible(false);
      setSearchQuery("");
      loadListenerData({ silent: true });
    } catch (err) {
      setSubmitFeedback({
        type: "error",
        text: err?.message || "Não foi possível enviar o pedido.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const isAnnouncing = Boolean(playerStatus?.announcing);
  const isPaused = playerStatus?.state === "paused" && !isAnnouncing;

  const nowPlayingAudio = currentPlayout?.audio || null;
  const nowPlayingThumb = getAudioThumbnail(nowPlayingAudio);
  const nowPlayingTitle =
    nowPlayingAudio?.title ||
    (currentPlayout ? `Faixa #${currentPlayout.id}` : "Nenhuma faixa no ar");
  const nowPlayingArtist = nowPlayingAudio?.creator || "GameNight Radio";
  const progressPercent =
    currentPlayout && totalDuration > 0
      ? Math.min(100, Math.round((elapsedSeconds / totalDuration) * 100))
      : 0;

  const pillLabel = isAnnouncing
    ? "AVISO AO VIVO NA GAMENIGHT"
    : isPaused
      ? "TRANSMISSÃO PAUSADA"
      : currentPlayout
        ? "TOCANDO AGORA NA GAMENIGHT"
        : "AGUARDANDO TRANSMISSÃO";

  const handleTopAction = () => {
    navigation.navigate(isAuthenticated ? "CONTA" : "ENTRAR");
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
          />
        }
      >
        {/* Top Bar igual ao Figma */}
        <View style={styles.topBar}>
          <View style={styles.brandRow}>
            <View
              style={[
                styles.liveDot,
                !isActivelyPlaying && styles.liveDotMuted,
              ]}
            />
            <Text style={styles.brandWordmark}>
              <Text style={styles.brandGame}>GAME</Text>
              <Text style={styles.brandNight}>NIGHT</Text>
            </Text>
          </View>

          <Pressable
            onPress={handleTopAction}
            style={({ pressed }) => [
              styles.accountPill,
              pressed && styles.pressed,
            ]}
            hitSlop={8}
          >
            {isAuthenticated ? (
              <>
                <View style={styles.miniAvatar}>
                  <Text style={styles.miniAvatarText}>
                    {getInitials(user?.login)}
                  </Text>
                </View>
                <Text style={styles.accountPillText} numberOfLines={1}>
                  @{user?.login}
                </Text>
              </>
            ) : (
              <>
                <Ionicons
                  name="log-in-outline"
                  size={15}
                  color={colors.primary}
                />
                <Text style={styles.accountPillText}>Entrar</Text>
              </>
            )}
          </Pressable>
        </View>

        {/* Capa / Player "No Ar" */}
        <View style={styles.artworkCard}>
          {nowPlayingThumb ? (
            <Image
              source={{ uri: nowPlayingThumb }}
              style={styles.artworkImage}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.artworkPlaceholder}>
              <View style={styles.artworkDisc}>
                <Ionicons
                  name={isAnnouncing ? "megaphone" : "musical-notes"}
                  size={44}
                  color={
                    isAnnouncing
                      ? colors.danger
                      : currentPlayout
                        ? colors.primary
                        : "#27272A"
                  }
                />
              </View>
            </View>
          )}

          {isAnnouncing ? (
            <View style={styles.announcementOverlayBadge}>
              <Ionicons name="radio" size={14} color={colors.textPrimary} />
              <Text style={styles.announcementOverlayText}>LOCUÇÃO AO VIVO</Text>
            </View>
          ) : null}

          <View style={styles.artworkBottomOverlay}>
            <Pressable
              onPress={handleToggleStream}
              style={({ pressed }) => [
                styles.listenButton,
                isListeningStream && styles.listenButtonActive,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name={isListeningStream ? "volume-high" : "headset-outline"}
                size={16}
                color={colors.textPrimary}
              />
              <Text style={styles.listenButtonText}>
                {isListeningStream ? "Ouvindo ao vivo" : "Ouvir transmissão"}
              </Text>
            </Pressable>

            <View style={styles.artworkEqualizerBadge}>
              <EqualizerBars
                color={
                  isAnnouncing
                    ? colors.danger
                    : isActivelyPlaying
                      ? colors.accent
                      : "#52525B"
                }
                size={20}
              />
            </View>
          </View>
        </View>

        {streamFeedback ? (
          <Text style={styles.streamHintText}>{streamFeedback}</Text>
        ) : null}

        <View style={styles.trackMetaSection}>
          <Text style={styles.trackTitle} numberOfLines={2}>
            {nowPlayingTitle}
          </Text>
          <Text style={styles.trackArtist} numberOfLines={1}>
            {nowPlayingArtist}
          </Text>

          <View
            style={[
              styles.playingPill,
              isAnnouncing && styles.playingPillDanger,
              !isActivelyPlaying && !isAnnouncing && styles.playingPillMuted,
            ]}
          >
            <View
              style={[
                styles.playingPillDot,
                isAnnouncing && styles.playingPillDotDanger,
                !isActivelyPlaying && !isAnnouncing && styles.playingPillDotMuted,
              ]}
            />
            <Text
              style={[
                styles.playingPillText,
                isAnnouncing && styles.playingPillTextDanger,
                !isActivelyPlaying && !isAnnouncing && styles.playingPillTextMuted,
              ]}
            >
              {pillLabel}
            </Text>
          </View>

          <View style={styles.progressRow}>
            <Text style={styles.timeText}>{formatDuration(elapsedSeconds)}</Text>
            <View style={styles.progressTrack}>
              <View
                style={[styles.progressFill, { width: `${progressPercent}%` }]}
              />
            </View>
            <Text style={styles.timeText}>{formatDuration(totalDuration)}</Text>
          </View>
        </View>

        {/* PRÓXIMAS NA FILA */}
        {upNext.length > 0 ? (
          <>
            <View style={styles.sectionDivider} />
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>PRÓXIMAS NA FILA</Text>
                <Text style={styles.sectionCount}>
                  {upNext.length} {upNext.length === 1 ? "faixa" : "faixas"}
                </Text>
              </View>
              <View style={styles.upNextCard}>
                {upNext.map((item, idx) => (
                  <View
                    key={item.id}
                    style={[
                      styles.upNextRow,
                      idx < upNext.length - 1 && styles.upNextRowDivider,
                    ]}
                  >
                    <Text style={styles.upNextIndex}>{idx + 1}</Text>
                    <View style={styles.songInfo}>
                      <Text style={styles.upNextTitle} numberOfLines={1}>
                        {item.audio?.title || `Faixa #${item.id}`}
                      </Text>
                      <Text style={styles.songArtist} numberOfLines={1}>
                        {item.audio?.creator || "GameNight Radio"}
                      </Text>
                    </View>
                    <Text style={styles.timeText}>
                      {formatDuration(item.duration_seconds)}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </>
        ) : null}

        <View style={styles.sectionDivider} />

        {loading ? (
          <LoadingState compact message="Carregando catálogo e pedidos..." />
        ) : error ? (
          <ErrorState
            title="Sem conexão com o servidor"
            message={error}
            onRetry={() => loadListenerData()}
            style={styles.errorMargin}
          />
        ) : null}

        {/* PEDIR MÚSICA */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>PEDIR MÚSICA</Text>
            <Pressable
              onPress={() => openRequestModal()}
              hitSlop={8}
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <Text style={styles.sectionAction}>+ Pedir por link</Text>
            </Pressable>
          </View>

          <View style={styles.searchWrapper}>
            <Ionicons name="search" size={18} color="#52525B" />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Buscar no catálogo ou colar link do YouTube..."
              placeholderTextColor="#52525B"
              autoCapitalize="none"
              style={styles.searchInput}
            />
            {searchQuery.length > 0 ? (
              <Pressable onPress={() => setSearchQuery("")} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color="#52525B" />
              </Pressable>
            ) : null}
          </View>

          <View style={styles.list}>
            {isQueryUrl ? (
              <View style={styles.songCard}>
                <View style={styles.songThumb}>
                  <Ionicons name="link" size={20} color={colors.primary} />
                </View>
                <View style={styles.songInfo}>
                  <Text style={styles.songTitle} numberOfLines={1}>
                    Pedir música do link
                  </Text>
                  <Text style={styles.songArtist} numberOfLines={1}>
                    {searchQuery.trim()}
                  </Text>
                </View>
                <Pressable
                  onPress={() =>
                    openRequestModal({
                      title: "Link personalizado",
                      url: searchQuery.trim(),
                    })
                  }
                  style={({ pressed }) => [
                    styles.requestButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.requestButtonText}>+ Pedir</Text>
                </Pressable>
              </View>
            ) : null}

            {filteredCatalog.length > 0 ? (
              filteredCatalog.map((song) => {
                const thumb = getAudioThumbnail(song);
                return (
                  <View key={song.id} style={styles.songCard}>
                    {thumb ? (
                      <Image
                        source={{ uri: thumb }}
                        style={styles.songThumbImg}
                        resizeMode="cover"
                      />
                    ) : (
                      <View style={styles.songThumb}>
                        <Ionicons
                          name="musical-note"
                          size={20}
                          color={colors.primary}
                        />
                      </View>
                    )}
                    <View style={styles.songInfo}>
                      <Text style={styles.songTitle} numberOfLines={1}>
                        {song.title || "Música sem título"}
                      </Text>
                      <Text style={styles.songArtist} numberOfLines={1}>
                        {song.creator || song.from_url}
                        {song.duration_seconds
                          ? ` · ${formatDuration(song.duration_seconds)}`
                          : ""}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() =>
                        openRequestModal({
                          title: song.title || "",
                          url: song.from_url || "",
                        })
                      }
                      style={({ pressed }) => [
                        styles.requestButton,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={styles.requestButtonText}>+ Pedir</Text>
                    </Pressable>
                  </View>
                );
              })
            ) : !isQueryUrl ? (
              <Pressable
                onPress={() => openRequestModal()}
                style={({ pressed }) => [
                  styles.emptyRequestCard,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.songThumb}>
                  <Ionicons
                    name="add-circle-outline"
                    size={22}
                    color={colors.primary}
                  />
                </View>
                <View style={styles.songInfo}>
                  <Text style={styles.songTitle}>
                    {searchQuery.trim()
                      ? "Nenhuma faixa encontrada no catálogo"
                      : "Envie um link de música"}
                  </Text>
                  <Text style={styles.songArtist}>
                    Toque aqui para pedir via URL com recado
                  </Text>
                </View>
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={styles.sectionDivider} />

        {/* MEUS PEDIDOS */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>MEUS PEDIDOS</Text>
            <Text style={styles.sectionCount}>
              {myRequests.length}{" "}
              {myRequests.length === 1 ? "pedido" : "pedidos"}
            </Text>
          </View>

          {!isAuthenticated ? (
            <Pressable
              onPress={() => navigation.navigate("ENTRAR")}
              style={({ pressed }) => [
                styles.emptyCard,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.emptyCardText}>
                Entre na sua conta para acompanhar o status dos seus pedidos.
              </Text>
              <Text style={styles.emptyCardAction}>Fazer login →</Text>
            </Pressable>
          ) : myRequests.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyCardText}>
                Você ainda não enviou pedidos de música.
              </Text>
            </View>
          ) : (
            <View style={styles.list}>
              {myRequests.map((item) => {
                const statusStyle =
                  REQUEST_STATUS_STYLES[item.status] ||
                  REQUEST_STATUS_STYLES.pending;
                return (
                  <View key={item.id} style={styles.myRequestCard}>
                    <View
                      style={[
                        styles.statusAccentBar,
                        { backgroundColor: statusStyle.barColor },
                      ]}
                    />
                    <View style={styles.songInfo}>
                      <Text style={styles.songTitle} numberOfLines={1}>
                        {item.title || item.from_url}
                      </Text>
                      <Text style={styles.songArtist} numberOfLines={1}>
                        {item.creator || "Pedido enviado"}
                        {item.message ? ` · “${item.message}”` : ""}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.statusPill,
                        { backgroundColor: statusStyle.pillBg },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusPillText,
                          { color: statusStyle.pillText },
                        ]}
                      >
                        {statusStyle.label}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Modal escuro de Pedido de Música */}
      <Modal
        visible={requestModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeRequestModal}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.flex}>
                <Text style={styles.modalTitle}>Pedir Música</Text>
                {selectedTitle ? (
                  <Text style={styles.modalSubtitle} numberOfLines={1}>
                    {selectedTitle}
                  </Text>
                ) : (
                  <Text style={styles.modalSubtitle}>
                    Cole o link do YouTube ou áudio e mande um recado
                  </Text>
                )}
              </View>
              <Pressable
                onPress={closeRequestModal}
                hitSlop={10}
                style={styles.modalCloseButton}
              >
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            {!isAuthenticated ? (
              <View style={styles.loginRequiredBox}>
                <Text style={styles.loginRequiredText}>
                  Você precisa estar autenticado para enviar pedidos à mesa do DJ.
                </Text>
                <Pressable
                  onPress={() => {
                    closeRequestModal();
                    navigation.navigate("ENTRAR");
                  }}
                  style={({ pressed }) => [
                    styles.modalSubmitButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.modalSubmitText}>Ir para Login</Text>
                </Pressable>
              </View>
            ) : (
              <>
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>LINK DA MÚSICA (URL)</Text>
                  <TextInput
                    value={requestUrl}
                    onChangeText={setRequestUrl}
                    placeholder="https://youtube.com/watch?v=..."
                    placeholderTextColor="#52525B"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    style={styles.modalInput}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>RECADO / DEDICATÓRIA</Text>
                  <TextInput
                    value={requestMessage}
                    onChangeText={setRequestMessage}
                    placeholder="Por favor! É minha favorita..."
                    placeholderTextColor="#52525B"
                    multiline
                    numberOfLines={3}
                    style={[styles.modalInput, styles.modalTextArea]}
                  />
                </View>

                {submitFeedback ? (
                  <Text style={styles.modalErrorText}>
                    {submitFeedback.text}
                  </Text>
                ) : null}

                <Pressable
                  onPress={handleSubmitRequest}
                  disabled={submitting}
                  style={({ pressed }) => [
                    styles.modalSubmitButton,
                    pressed && styles.pressed,
                    submitting && styles.disabled,
                  ]}
                >
                  {submitting ? (
                    <View style={styles.submittingRow}>
                      <ActivityIndicator color={colors.textPrimary} />
                      <Text style={styles.modalSubmitText}>
                        Processando faixa...
                      </Text>
                    </View>
                  ) : (
                    <Text style={styles.modalSubmitText}>Enviar Pedido</Text>
                  )}
                </Pressable>
              </>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 32,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.danger,
  },
  liveDotMuted: {
    backgroundColor: "#52525B",
  },
  brandWordmark: {
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: 0.2,
  },
  brandGame: {
    color: colors.textPrimary,
  },
  brandNight: {
    color: colors.accent,
  },
  accountPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: 160,
  },
  miniAvatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#231C34",
    alignItems: "center",
    justifyContent: "center",
  },
  miniAvatarText: {
    color: "#C4B5FD",
    fontSize: 10,
    fontWeight: "800",
  },
  accountPillText: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: "700",
  },
  artworkCard: {
    width: "100%",
    aspectRatio: 1,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#1E1E22",
    borderRadius: 18,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  artworkImage: {
    width: "100%",
    height: "100%",
  },
  artworkPlaceholder: {
    alignItems: "center",
    justifyContent: "center",
  },
  artworkDisc: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: "#0E0D14",
    borderWidth: 1,
    borderColor: "#252136",
    alignItems: "center",
    justifyContent: "center",
  },
  announcementOverlayBadge: {
    position: "absolute",
    top: 14,
    left: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(220, 38, 38, 0.92)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  announcementOverlayText: {
    color: colors.textPrimary,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.9,
  },
  artworkBottomOverlay: {
    position: "absolute",
    left: 14,
    right: 14,
    bottom: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  listenButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "rgba(9, 9, 11, 0.82)",
    borderWidth: 1,
    borderColor: "rgba(139, 111, 201, 0.55)",
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  listenButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  listenButtonText: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: "700",
  },
  artworkEqualizerBadge: {
    backgroundColor: "rgba(9, 9, 11, 0.72)",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  streamHintText: {
    color: colors.textSecondary,
    fontSize: 12,
    marginBottom: 10,
    lineHeight: 17,
  },
  trackMetaSection: {
    gap: 6,
  },
  trackTitle: {
    color: colors.textPrimary,
    fontSize: 24,
    fontWeight: "900",
    letterSpacing: -0.4,
  },
  trackArtist: {
    color: colors.textSecondary,
    fontSize: 15,
    fontWeight: "500",
    marginBottom: 8,
  },
  playingPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(245, 158, 11, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.35)",
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    marginBottom: 12,
  },
  playingPillDanger: {
    backgroundColor: "rgba(220, 38, 38, 0.14)",
    borderColor: "rgba(220, 38, 38, 0.45)",
  },
  playingPillMuted: {
    backgroundColor: "rgba(113, 113, 122, 0.1)",
    borderColor: "#27272A",
  },
  playingPillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.accent,
  },
  playingPillDotDanger: {
    backgroundColor: colors.danger,
  },
  playingPillDotMuted: {
    backgroundColor: "#71717A",
  },
  playingPillText: {
    color: colors.accent,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.9,
  },
  playingPillTextDanger: {
    color: "#EF4444",
  },
  playingPillTextMuted: {
    color: colors.textSecondary,
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  timeText: {
    color: "#71717A",
    fontSize: 11,
    fontWeight: "600",
    minWidth: 30,
  },
  progressTrack: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: "#27272A",
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: colors.primary,
    borderRadius: 2,
  },
  sectionDivider: {
    height: 1,
    backgroundColor: "#18181B",
    marginVertical: 22,
  },
  errorMargin: {
    marginBottom: 18,
  },
  section: {
    gap: 12,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    color: "#71717A",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.2,
  },
  sectionAction: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "700",
  },
  sectionCount: {
    color: "#71717A",
    fontSize: 12,
    fontWeight: "500",
  },
  upNextCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#1E1E22",
    borderRadius: 16,
    overflow: "hidden",
  },
  upNextRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  upNextRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: "#1E1E22",
  },
  upNextIndex: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "800",
    width: 18,
    textAlign: "center",
  },
  upNextTitle: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: "700",
  },
  searchWrapper: {
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 14,
    height: "100%",
  },
  list: {
    gap: 10,
  },
  songCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#1E1E22",
    borderRadius: 14,
    padding: 12,
  },
  songThumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: "#1A1625",
    borderWidth: 1,
    borderColor: "#2C2440",
    alignItems: "center",
    justifyContent: "center",
  },
  songThumbImg: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: "#1A1625",
  },
  songInfo: {
    flex: 1,
    gap: 2,
  },
  songTitle: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
  songArtist: {
    color: "#71717A",
    fontSize: 12,
  },
  requestButton: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  requestButtonText: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: "700",
  },
  emptyRequestCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#1E1E22",
    borderRadius: 14,
    padding: 14,
  },
  emptyCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#1E1E22",
    borderRadius: 14,
    padding: 18,
    alignItems: "center",
    gap: 8,
  },
  emptyCardText: {
    color: "#71717A",
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
  },
  emptyCardAction: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: "700",
  },
  myRequestCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#1E1E22",
    borderRadius: 14,
    paddingVertical: 14,
    paddingRight: 14,
    paddingLeft: 12,
  },
  statusAccentBar: {
    width: 3,
    height: 30,
    borderRadius: 2,
  },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.84,
  },
  disabled: {
    opacity: 0.65,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.78)",
    justifyContent: "center",
    paddingHorizontal: 22,
  },
  modalCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 20,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 18,
  },
  modalTitle: {
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: "800",
  },
  modalSubtitle: {
    color: colors.textSecondary,
    fontSize: 13,
    marginTop: 2,
  },
  modalCloseButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  loginRequiredBox: {
    gap: 14,
  },
  loginRequiredText: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  fieldGroup: {
    marginBottom: 14,
  },
  fieldLabel: {
    color: "#71717A",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    marginBottom: 8,
  },
  modalInput: {
    height: 48,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    color: colors.textPrimary,
    fontSize: 14,
  },
  modalTextArea: {
    height: 88,
    paddingTop: 12,
    textAlignVertical: "top",
  },
  modalErrorText: {
    color: "#EF4444",
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 12,
  },
  modalSubmitButton: {
    height: 50,
    backgroundColor: colors.primary,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  submittingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  modalSubmitText: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: "700",
  },
});

export default ListenerScreen;
