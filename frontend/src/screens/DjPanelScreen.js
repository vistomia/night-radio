import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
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
import audioService from "../services/audioService";
import queueService from "../services/queueService";
import requestService from "../services/requestService";
import colors from "../theme/colors";
import {
  formatDuration,
  getAudioThumbnail,
  getInitials,
} from "../utils/formatters";

const FORMAT_OPTIONS = ["mp3", "wav", "ogg", "m4a", "webm"];

export function DjPanelScreen({ navigation }) {
  const { user, isAuthenticated, canAccessDjPanel, apiUrl } = useAuth();
  const isFocused = useIsFocused();

  const [playerStatus, setPlayerStatus] = useState(null);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [activeAudios, setActiveAudios] = useState([]);
  const [allQueueItems, setAllQueueItems] = useState([]);
  const [queueTab, setQueueTab] = useState("active"); // "active" | "history"
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [actionFeedback, setActionFeedback] = useState(null);
  const [busyControl, setBusyControl] = useState(null);

  // Modal para adicionar áudio à fila (POST /playoutQueue)
  const [enqueueModalVisible, setEnqueueModalVisible] = useState(false);
  const [enqueueSearch, setEnqueueSearch] = useState("");
  const [enqueuingId, setEnqueuingId] = useState(null);

  // Modal de Aviso ao Vivo (POST /playoutQueue/recorder)
  const [liveModalVisible, setLiveModalVisible] = useState(false);
  const [liveMode, setLiveMode] = useState("catalog"); // "catalog" | "record"
  const [selectedAnnouncementAudioId, setSelectedAnnouncementAudioId] =
    useState(null);
  const [announcementTitle, setAnnouncementTitle] = useState("Aviso ao vivo");
  const [announcementMessage, setAnnouncementMessage] = useState("");
  const [announcementFormat, setAnnouncementFormat] = useState("webm");
  const [recordedBase64, setRecordedBase64] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [sendingAlert, setSendingAlert] = useState(false);

  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);

  const loadPanelData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    }
    setError(null);

    try {
      const [statusData, audios, playoutQueue] = await Promise.all([
        queueService.getPlayerStatus(),
        audioService.getAudios(),
        queueService.getQueue(),
      ]);

      setPlayerStatus(statusData);
      setPendingRequests(audios.filter((item) => item.status === "pending"));
      setActiveAudios(audios.filter((item) => item.status === "active"));
      setAllQueueItems(playoutQueue);
    } catch (err) {
      setError(
        err?.message || "Não foi possível carregar o Painel de Controle."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (isFocused && canAccessDjPanel) {
      loadPanelData({ silent: !loading });
    }
  }, [isFocused, canAccessDjPanel, apiUrl, loadPanelData]);

  useEffect(() => {
    if (!isFocused || !canAccessDjPanel) return undefined;
    const interval = setInterval(() => {
      loadPanelData({ silent: true });
    }, 4000);
    return () => clearInterval(interval);
  }, [isFocused, canAccessDjPanel, loadPanelData]);

  const activeQueue = useMemo(
    () =>
      allQueueItems.filter(
        (item) => item.status === "playing" || item.status === "not_played"
      ),
    [allQueueItems]
  );

  const historyQueue = useMemo(
    () =>
      allQueueItems
        .filter(
          (item) => item.status === "played" || item.status === "skipped"
        )
        .reverse(),
    [allQueueItems]
  );

  const filteredActiveAudios = useMemo(() => {
    const q = enqueueSearch.trim().toLowerCase();
    if (!q) return activeAudios;
    return activeAudios.filter(
      (item) =>
        (item.title || "").toLowerCase().includes(q) ||
        (item.creator || "").toLowerCase().includes(q)
    );
  }, [activeAudios, enqueueSearch]);

  const getNextQueuePosition = useCallback(() => {
    const maxPos = activeQueue.reduce(
      (max, item) => Math.max(max, Number(item.position) || 0),
      0
    );
    return maxPos + 1;
  }, [activeQueue]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadPanelData({ silent: true });
  };

  // Controles reais do PlayerService (FFmpeg / HLS)
  const handlePlayerAction = async (action) => {
    setActionFeedback(null);
    setBusyControl(action);
    try {
      let nextStatus;
      if (action === "play") {
        nextStatus = await queueService.play();
      } else if (action === "pause") {
        nextStatus = await queueService.pause();
      } else if (action === "skip") {
        nextStatus = await queueService.skip();
      }
      if (nextStatus) {
        setPlayerStatus(nextStatus);
      }
      setActionFeedback({
        type: "success",
        text:
          action === "play"
            ? nextStatus?.state === "playing"
              ? "Transmissão iniciada / retomada."
              : "Nenhuma faixa pendente na fila para reproduzir."
            : action === "pause"
              ? "Transmissão pausada."
              : "Faixa atual pulada na transmissão.",
      });
      loadPanelData({ silent: true });
    } catch (err) {
      setActionFeedback({
        type: "error",
        text: err?.message || "Falha ao controlar a transmissão.",
      });
    } finally {
      setBusyControl(null);
    }
  };

  const handleEnqueueAudio = async (audio) => {
    setActionFeedback(null);
    setEnqueuingId(audio.id);
    try {
      await queueService.addToQueue({
        audio_id: audio.id,
        position: getNextQueuePosition(),
        duration_seconds: Math.max(1, Number(audio.duration_seconds) || 1),
      });
      setActionFeedback({
        type: "success",
        text: `“${audio.title}” adicionada à fila de reprodução.`,
      });
      setEnqueueModalVisible(false);
      loadPanelData({ silent: true });
    } catch (err) {
      setActionFeedback({
        type: "error",
        text: err?.message || "Não foi possível adicionar à fila.",
      });
    } finally {
      setEnqueuingId(null);
    }
  };

  const handleValidate = async (reqItem, approve, enqueueToo = false) => {
    setActionFeedback(null);
    try {
      if (approve) {
        await requestService.approveRequest(reqItem.id);
        if (enqueueToo) {
          await queueService.addToQueue({
            audio_id: reqItem.id,
            position: getNextQueuePosition(),
            duration_seconds: Math.max(1, Number(reqItem.duration_seconds) || 1),
          });
        }
      } else {
        await requestService.rejectRequest(reqItem.id);
      }
      setPendingRequests((prev) =>
        prev.filter((item) => item.id !== reqItem.id)
      );
      setActionFeedback({
        type: "success",
        text: approve
          ? enqueueToo
            ? "Pedido aprovado e adicionado à fila!"
            : "Pedido aprovado no acervo."
          : "Pedido rejeitado.",
      });
      loadPanelData({ silent: true });
    } catch (err) {
      setActionFeedback({
        type: "error",
        text: err?.message || "Não foi possível atualizar o pedido.",
      });
    }
  };

  const handleSkipQueueItem = async (item) => {
    setActionFeedback(null);
    try {
      if (item.status === "playing") {
        await queueService.skip();
      } else {
        await queueService.patchQueueItem(item.id, { status: "skipped" });
      }
      setActionFeedback({
        type: "success",
        text: "Faixa pulada na fila de reprodução.",
      });
      loadPanelData({ silent: true });
    } catch (err) {
      setActionFeedback({
        type: "error",
        text: err?.message || "Não foi possível pular a faixa.",
      });
    }
  };

  const handleRemoveQueueItem = async (queueId) => {
    setActionFeedback(null);
    try {
      await queueService.removeFromQueue(queueId);
      setActionFeedback({
        type: "success",
        text: "Item removido da fila.",
      });
      loadPanelData({ silent: true });
    } catch (err) {
      setActionFeedback({
        type: "error",
        text: err?.message || "Não foi possível remover o item.",
      });
    }
  };

  const handleMoveQueueItem = async (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= activeQueue.length) return;
    const currentItem = activeQueue[index];
    const swapItem = activeQueue[targetIndex];
    if (currentItem.status === "playing" || swapItem.status === "playing") {
      return;
    }

    const nextPosA =
      swapItem.position === currentItem.position
        ? Math.max(1, currentItem.position + direction)
        : swapItem.position;
    const nextPosB = currentItem.position;

    setActionFeedback(null);
    try {
      await Promise.all([
        queueService.patchQueueItem(currentItem.id, { position: nextPosA }),
        queueService.patchQueueItem(swapItem.id, { position: nextPosB }),
      ]);
      loadPanelData({ silent: true });
    } catch (err) {
      setActionFeedback({
        type: "error",
        text: err?.message || "Não foi possível reordenar a fila.",
      });
    }
  };

  // Gravação de microfone no navegador (Web MediaRecorder -> base64)
  const canUseWebRecorder =
    Platform.OS === "web" &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof window !== "undefined" &&
    typeof window.MediaRecorder !== "undefined";

  const handleToggleWebRecording = async () => {
    if (!canUseWebRecorder) return;

    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new window.MediaRecorder(stream);
      recordedChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(recordedChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === "string") {
            setRecordedBase64(reader.result);
            setAnnouncementFormat("webm");
          }
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setActionFeedback({
        type: "error",
        text: "Permissão de microfone negada ou dispositivo indisponível.",
      });
    }
  };

  const openLiveModal = () => {
    setSelectedAnnouncementAudioId(activeAudios[0]?.id ?? null);
    setLiveMode("catalog");
    setAnnouncementTitle("Aviso ao vivo");
    setAnnouncementMessage("");
    setRecordedBase64("");
    setLiveModalVisible(true);
  };

  const handleConfirmLiveAlert = async () => {
    setActionFeedback(null);
    setSendingAlert(true);
    try {
      if (liveMode === "catalog") {
        if (!selectedAnnouncementAudioId) {
          throw new Error("Selecione um áudio aprovado do catálogo.");
        }
        await queueService.sendUrgentAnnouncement({
          audio_id: selectedAnnouncementAudioId,
        });
      } else {
        if (!recordedBase64.trim()) {
          throw new Error(
            "Grave uma locução ou cole o áudio em base64 para transmitir."
          );
        }
        await queueService.sendUrgentAnnouncement({
          audio_base64: recordedBase64.trim(),
          format: announcementFormat,
          title: announcementTitle.trim() || "Aviso ao vivo",
          creator: user?.login || "locutor",
          message: announcementMessage.trim(),
        });
      }

      setLiveModalVisible(false);
      setRecordedBase64("");
      setActionFeedback({
        type: "success",
        text: "Aviso ao vivo disparado no topo da transmissão!",
      });
      loadPanelData({ silent: true });
    } catch (err) {
      setActionFeedback({
        type: "error",
        text: err?.message || "Falha ao acionar aviso ao vivo.",
      });
    } finally {
      setSendingAlert(false);
    }
  };

  if (!isAuthenticated || !canAccessDjPanel) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top"]}>
        <View style={styles.guardContainer}>
          <View style={styles.guardCard}>
            <View style={styles.guardIconBox}>
              <Ionicons
                name="shield-outline"
                size={28}
                color={colors.primary}
              />
            </View>
            <Text style={styles.guardTitle}>Acesso Restrito à Equipe</Text>
            <Text style={styles.guardSubtitle}>
              O Painel do DJ e a moderação de pedidos exigem login com perfil
              Validador ou Admin.
            </Text>
            <Pressable
              onPress={() =>
                navigation.navigate(isAuthenticated ? "CONTA" : "ENTRAR")
              }
              style={({ pressed }) => [
                styles.guardButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.guardButtonText}>
                {isAuthenticated ? "Ver minha conta" : "Fazer login"}
              </Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const modeLabel = user?.type === "validator" ? "VALIDATOR MODE" : "ADMIN DJ MODE";
  const isPlaying = playerStatus?.state === "playing";
  const isPaused = playerStatus?.state === "paused";
  const isAnnouncing = Boolean(playerStatus?.announcing);
  const currentOnAir = playerStatus?.announcement || playerStatus?.current;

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
        {/* Indicador superior DJ MODE */}
        <View style={styles.modeRow}>
          <Text style={styles.modeText}>{modeLabel}</Text>
          <View style={styles.modeDot} />
        </View>

        {/* Cabeçalho principal igual ao Figma */}
        <View style={styles.topBar}>
          <View style={styles.headerLeft}>
            <View style={styles.brandRow}>
              <View
                style={[
                  styles.liveDot,
                  !isPlaying && !isAnnouncing && styles.liveDotMuted,
                ]}
              />
              <Text style={styles.brandWordmark}>
                <Text style={styles.brandGame}>GAME</Text>
                <Text style={styles.brandNight}>NIGHT</Text>
              </Text>
              <Text style={styles.headerSeparator}>·</Text>
              <Text style={styles.headerTag}>DJ PANEL</Text>
            </View>
            <Text style={styles.headerSubtitle}>
              Painel de Controle · @{user?.login}
            </Text>
          </View>

          <Pressable
            onPress={() => navigation.navigate("CONTA")}
            style={({ pressed }) => [
              styles.backCircle,
              pressed && styles.pressed,
            ]}
            hitSlop={8}
          >
            <Ionicons
              name="person-outline"
              size={17}
              color={colors.textSecondary}
            />
          </Pressable>
        </View>

        {/* Deck de Controle do Player FFmpeg/HLS */}
        <View style={styles.deckCard}>
          <View style={styles.deckTopRow}>
            <View style={styles.deckStatusPill}>
              <View
                style={[
                  styles.deckStatusDot,
                  isAnnouncing
                    ? styles.dotDanger
                    : isPlaying
                      ? styles.dotSuccess
                      : isPaused
                        ? styles.dotAccent
                        : styles.dotMuted,
                ]}
              />
              <Text style={styles.deckStatusText}>
                {isAnnouncing
                  ? "AVISO AO VIVO"
                  : isPlaying
                    ? "TRANSMITINDO"
                    : isPaused
                      ? "PAUSADO"
                      : "EM ESPERA"}
              </Text>
            </View>
            {currentOnAir ? (
              <EqualizerBars
                color={
                  isAnnouncing
                    ? colors.danger
                    : isPlaying
                      ? colors.accent
                      : "#52525B"
                }
                size={16}
              />
            ) : null}
          </View>

          <View style={styles.deckTrackBlock}>
            <Text style={styles.deckTrackTitle} numberOfLines={1}>
              {currentOnAir?.audio?.title || "Nenhuma faixa em reprodução"}
            </Text>
            <Text style={styles.deckTrackArtist} numberOfLines={1}>
              {currentOnAir?.audio?.creator ||
                "Adicione faixas na fila e aperte Play para iniciar o stream HLS"}
            </Text>
          </View>

          <View style={styles.deckControlsRow}>
            <Pressable
              onPress={() => handlePlayerAction(isPlaying ? "pause" : "play")}
              disabled={busyControl !== null}
              style={({ pressed }) => [
                styles.deckPrimaryBtn,
                isPlaying && styles.deckPauseBtn,
                pressed && styles.pressed,
                busyControl !== null && styles.disabled,
              ]}
            >
              {busyControl === "play" || busyControl === "pause" ? (
                <ActivityIndicator color={colors.textPrimary} size="small" />
              ) : (
                <>
                  <Ionicons
                    name={isPlaying ? "pause" : "play"}
                    size={16}
                    color={colors.textPrimary}
                  />
                  <Text style={styles.deckBtnText}>
                    {isPlaying ? "Pausar" : isPaused ? "Retomar" : "Iniciar"}
                  </Text>
                </>
              )}
            </Pressable>

            <Pressable
              onPress={() => handlePlayerAction("skip")}
              disabled={busyControl !== null || (!currentOnAir && !isAnnouncing)}
              style={({ pressed }) => [
                styles.deckSecondaryBtn,
                pressed && styles.pressed,
                (busyControl !== null || (!currentOnAir && !isAnnouncing)) &&
                  styles.disabled,
              ]}
            >
              {busyControl === "skip" ? (
                <ActivityIndicator color={colors.textPrimary} size="small" />
              ) : (
                <>
                  <Ionicons
                    name="play-skip-forward"
                    size={16}
                    color={colors.textPrimary}
                  />
                  <Text style={styles.deckBtnText}>Pular</Text>
                </>
              )}
            </Pressable>
          </View>
        </View>

        {/* Botão vermelho de emergência */}
        <Pressable
          onPress={openLiveModal}
          style={({ pressed }) => [
            styles.emergencyButton,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons
            name="warning-outline"
            size={20}
            color={colors.textPrimary}
          />
          <Text style={styles.emergencyButtonText}>
            Cortar Áudio / Aviso ao Vivo
          </Text>
        </Pressable>

        {actionFeedback ? (
          <View
            style={[
              styles.feedbackBanner,
              actionFeedback.type === "error"
                ? styles.feedbackErrorBorder
                : styles.feedbackSuccessBorder,
            ]}
          >
            <Text
              style={[
                styles.feedbackText,
                actionFeedback.type === "error"
                  ? styles.feedbackErrorText
                  : styles.feedbackSuccessText,
              ]}
            >
              {actionFeedback.text}
            </Text>
          </View>
        ) : null}

        {loading ? (
          <LoadingState message="Sincronizando fila e pedidos..." />
        ) : error ? (
          <ErrorState
            title="Sem conexão com o servidor"
            message={error}
            onRetry={() => loadPanelData()}
          />
        ) : (
          <>
            {/* FILA DE REPRODUÇÃO */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>FILA DE REPRODUÇÃO</Text>
                <Pressable
                  onPress={() => {
                    setEnqueueSearch("");
                    setEnqueueModalVisible(true);
                  }}
                  hitSlop={8}
                  style={({ pressed }) => [pressed && styles.pressed]}
                >
                  <Text style={styles.sectionAction}>+ Adicionar faixa</Text>
                </Pressable>
              </View>

              <View style={styles.subTabsRow}>
                <Pressable
                  onPress={() => setQueueTab("active")}
                  style={[
                    styles.subTabPill,
                    queueTab === "active" && styles.subTabPillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.subTabText,
                      queueTab === "active" && styles.subTabTextActive,
                    ]}
                  >
                    Na Fila ({activeQueue.length})
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setQueueTab("history")}
                  style={[
                    styles.subTabPill,
                    queueTab === "history" && styles.subTabPillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.subTabText,
                      queueTab === "history" && styles.subTabTextActive,
                    ]}
                  >
                    Histórico ({historyQueue.length})
                  </Text>
                </Pressable>
              </View>

              <View style={styles.queueCard}>
                {queueTab === "active" ? (
                  activeQueue.length === 0 ? (
                    <View style={styles.emptyBox}>
                      <Text style={styles.emptyText}>
                        Nenhuma faixa na fila de reprodução.
                      </Text>
                    </View>
                  ) : (
                    activeQueue.map((item, index) => {
                      const isRowPlaying = item.status === "playing";
                      const isLast = index === activeQueue.length - 1;
                      const canMoveUp =
                        !isRowPlaying &&
                        index > 0 &&
                        activeQueue[index - 1]?.status !== "playing";
                      const canMoveDown = !isRowPlaying && !isLast;

                      return (
                        <View
                          key={item.id}
                          style={[
                            styles.queueRow,
                            !isLast && styles.queueRowDivider,
                          ]}
                        >
                          <View style={styles.queueLeftSlot}>
                            {isRowPlaying ? (
                              <EqualizerBars color={colors.primary} size={16} />
                            ) : (
                              <Text style={styles.queueIndex}>
                                {item.position ?? index + 1}
                              </Text>
                            )}
                          </View>

                          <View style={styles.queueInfo}>
                            <Text
                              style={[
                                styles.queueTitle,
                                isRowPlaying && styles.queueTitlePlaying,
                              ]}
                              numberOfLines={1}
                            >
                              {item.audio?.title || `Faixa #${item.id}`}
                            </Text>
                            <Text style={styles.queueArtist} numberOfLines={1}>
                              {item.audio?.creator || "GameNight Radio"} ·{" "}
                              {formatDuration(item.duration_seconds)}
                            </Text>
                          </View>

                          <View style={styles.queueRowActions}>
                            {!isRowPlaying ? (
                              <>
                                <Pressable
                                  onPress={() => handleMoveQueueItem(index, -1)}
                                  disabled={!canMoveUp}
                                  style={[
                                    styles.miniIconBtn,
                                    !canMoveUp && styles.disabled,
                                  ]}
                                  hitSlop={4}
                                >
                                  <Ionicons
                                    name="chevron-up"
                                    size={14}
                                    color={colors.textSecondary}
                                  />
                                </Pressable>
                                <Pressable
                                  onPress={() => handleMoveQueueItem(index, 1)}
                                  disabled={!canMoveDown}
                                  style={[
                                    styles.miniIconBtn,
                                    !canMoveDown && styles.disabled,
                                  ]}
                                  hitSlop={4}
                                >
                                  <Ionicons
                                    name="chevron-down"
                                    size={14}
                                    color={colors.textSecondary}
                                  />
                                </Pressable>
                              </>
                            ) : null}

                            <Pressable
                              onPress={() => handleSkipQueueItem(item)}
                              style={({ pressed }) => [
                                styles.miniIconBtn,
                                pressed && styles.pressed,
                              ]}
                              hitSlop={4}
                            >
                              <Ionicons
                                name="play-skip-forward-outline"
                                size={14}
                                color={colors.textSecondary}
                              />
                            </Pressable>

                            {!isRowPlaying ? (
                              <Pressable
                                onPress={() => handleRemoveQueueItem(item.id)}
                                style={({ pressed }) => [
                                  styles.miniIconBtn,
                                  pressed && styles.pressed,
                                ]}
                                hitSlop={4}
                              >
                                <Ionicons
                                  name="trash-outline"
                                  size={14}
                                  color="#EF4444"
                                />
                              </Pressable>
                            ) : null}
                          </View>
                        </View>
                      );
                    })
                  )
                ) : historyQueue.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Text style={styles.emptyText}>
                      Nenhuma faixa tocada ou pulada ainda.
                    </Text>
                  </View>
                ) : (
                  historyQueue.slice(0, 15).map((item, index) => (
                    <View
                      key={item.id}
                      style={[
                        styles.queueRow,
                        index < Math.min(historyQueue.length, 15) - 1 &&
                          styles.queueRowDivider,
                      ]}
                    >
                      <Ionicons
                        name={
                          item.status === "played"
                            ? "checkmark-circle"
                            : "play-skip-forward-circle"
                        }
                        size={18}
                        color={
                          item.status === "played" ? colors.success : "#71717A"
                        }
                      />
                      <View style={styles.queueInfo}>
                        <Text style={styles.queueTitle} numberOfLines={1}>
                          {item.audio?.title || `Faixa #${item.id}`}
                        </Text>
                        <Text style={styles.queueArtist} numberOfLines={1}>
                          {item.audio?.creator || "GameNight Radio"} ·{" "}
                          {item.status === "played" ? "Tocada" : "Pulada"}
                        </Text>
                      </View>
                      {item.audio?.status === "active" ? (
                        <Pressable
                          onPress={() => handleEnqueueAudio(item.audio)}
                          style={({ pressed }) => [
                            styles.miniIconBtn,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Ionicons
                            name="add"
                            size={16}
                            color={colors.primary}
                          />
                        </Pressable>
                      ) : null}
                    </View>
                  ))
                )}
              </View>
            </View>

            <View style={styles.sectionDivider} />

            {/* PEDIDOS RECEBIDOS */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>PEDIDOS RECEBIDOS</Text>
                <View style={styles.newRequestsBadge}>
                  <View style={styles.newRequestsDot} />
                  <Text style={styles.newRequestsText}>
                    {pendingRequests.length}{" "}
                    {pendingRequests.length === 1 ? "novo" : "novos"}
                  </Text>
                </View>
              </View>

              {pendingRequests.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyText}>
                    Nenhum pedido pendente de aprovação no momento.
                  </Text>
                </View>
              ) : (
                <View style={styles.requestsList}>
                  {pendingRequests.map((reqItem) => {
                    const requesterLogin =
                      reqItem.user_requester?.login ||
                      (typeof reqItem.user_requester === "number"
                        ? `usuario_${reqItem.user_requester}`
                        : "ouvinte");
                    const thumb = getAudioThumbnail(reqItem);

                    return (
                      <View key={reqItem.id} style={styles.requestCard}>
                        <View style={styles.requestTopRow}>
                          {thumb ? (
                            <Image
                              source={{ uri: thumb }}
                              style={styles.requestThumb}
                              resizeMode="cover"
                            />
                          ) : (
                            <View style={styles.avatarCircle}>
                              <Text style={styles.avatarText}>
                                {getInitials(requesterLogin)}
                              </Text>
                            </View>
                          )}

                          <View style={styles.requestInfo}>
                            <View style={styles.requesterLine}>
                              <Text style={styles.requesterHandle}>
                                @{requesterLogin}
                              </Text>
                              <Text style={styles.requesterMeta}>
                                #{reqItem.id}
                                {reqItem.duration_seconds
                                  ? ` · ${formatDuration(reqItem.duration_seconds)}`
                                  : ""}
                              </Text>
                            </View>

                            <Text style={styles.requestTitle} numberOfLines={2}>
                              {reqItem.title || reqItem.from_url}
                            </Text>
                            <Text
                              style={styles.requestArtist}
                              numberOfLines={1}
                            >
                              {reqItem.creator || reqItem.from_url}
                            </Text>

                            {reqItem.message ? (
                              <Text style={styles.requestMessage}>
                                “{reqItem.message}”
                              </Text>
                            ) : null}
                          </View>
                        </View>

                        <View style={styles.requestActions}>
                          <Pressable
                            onPress={() => handleValidate(reqItem, false)}
                            style={({ pressed }) => [
                              styles.rejectButton,
                              pressed && styles.pressed,
                            ]}
                          >
                            <Ionicons
                              name="close"
                              size={15}
                              color={colors.textPrimary}
                            />
                            <Text style={styles.actionButtonText}>Rejeitar</Text>
                          </Pressable>

                          <Pressable
                            onPress={() => handleValidate(reqItem, true, false)}
                            style={({ pressed }) => [
                              styles.approveOnlyButton,
                              pressed && styles.pressed,
                            ]}
                          >
                            <Ionicons
                              name="checkmark"
                              size={15}
                              color={colors.textPrimary}
                            />
                            <Text style={styles.actionButtonText}>Aprovar</Text>
                          </Pressable>

                          <Pressable
                            onPress={() => handleValidate(reqItem, true, true)}
                            style={({ pressed }) => [
                              styles.approveButton,
                              pressed && styles.pressed,
                            ]}
                          >
                            <Ionicons
                              name="list"
                              size={15}
                              color={colors.textPrimary}
                            />
                            <Text style={styles.actionButtonText}>+ Fila</Text>
                          </Pressable>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>

      {/* Modal para Adicionar Áudio Aprovado à Fila */}
      <Modal
        visible={enqueueModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setEnqueueModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, styles.modalTallCard]}>
            <View style={styles.modalHeader}>
              <View style={styles.flex}>
                <Text style={styles.modalTitle}>Adicionar à Fila</Text>
                <Text style={styles.modalSubtitle}>
                  Escolha uma faixa aprovada do acervo
                </Text>
              </View>
              <Pressable
                onPress={() => setEnqueueModalVisible(false)}
                hitSlop={10}
                style={styles.modalCloseButton}
              >
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <TextInput
              value={enqueueSearch}
              onChangeText={setEnqueueSearch}
              placeholder="Filtrar por título ou artista..."
              placeholderTextColor="#52525B"
              style={styles.modalInput}
            />

            <ScrollView
              style={styles.modalScrollList}
              showsVerticalScrollIndicator={false}
            >
              {filteredActiveAudios.length === 0 ? (
                <Text style={styles.emptyModalText}>
                  Nenhum áudio aprovado encontrado. Aprove pedidos ou adicione
                  faixas na aba Acervo.
                </Text>
              ) : (
                filteredActiveAudios.map((audio) => (
                  <Pressable
                    key={audio.id}
                    onPress={() => handleEnqueueAudio(audio)}
                    disabled={enqueuingId === audio.id}
                    style={({ pressed }) => [
                      styles.pickerRow,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.queueInfo}>
                      <Text style={styles.queueTitle} numberOfLines={1}>
                        {audio.title}
                      </Text>
                      <Text style={styles.queueArtist} numberOfLines={1}>
                        {audio.creator} · {formatDuration(audio.duration_seconds)}
                      </Text>
                    </View>
                    {enqueuingId === audio.id ? (
                      <ActivityIndicator color={colors.primary} size="small" />
                    ) : (
                      <View style={styles.addChip}>
                        <Text style={styles.addChipText}>+ Fila</Text>
                      </View>
                    )}
                  </Pressable>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Modal de Aviso ao Vivo (POST /playoutQueue/recorder) */}
      <Modal
        visible={liveModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLiveModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, styles.modalTallCard]}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <Ionicons name="warning" size={20} color={colors.danger} />
                <Text style={styles.modalTitle}>Aviso ao Vivo</Text>
              </View>
              <Pressable
                onPress={() => setLiveModalVisible(false)}
                hitSlop={10}
                style={styles.modalCloseButton}
              >
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <Text style={styles.modalBodyText}>
              Pausa a música atual, transmite o aviso imediatamente no stream HLS
              e retoma a música ao terminar.
            </Text>

            <View style={styles.subTabsRow}>
              <Pressable
                onPress={() => setLiveMode("catalog")}
                style={[
                  styles.subTabPill,
                  liveMode === "catalog" && styles.subTabPillActive,
                ]}
              >
                <Text
                  style={[
                    styles.subTabText,
                    liveMode === "catalog" && styles.subTabTextActive,
                  ]}
                >
                  Áudio do Acervo
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setLiveMode("record")}
                style={[
                  styles.subTabPill,
                  liveMode === "record" && styles.subTabPillActive,
                ]}
              >
                <Text
                  style={[
                    styles.subTabText,
                    liveMode === "record" && styles.subTabTextActive,
                  ]}
                >
                  Locução / Base64
                </Text>
              </Pressable>
            </View>

            {liveMode === "catalog" ? (
              <ScrollView
                style={styles.modalScrollList}
                showsVerticalScrollIndicator={false}
              >
                {activeAudios.length === 0 ? (
                  <Text style={styles.emptyModalText}>
                    Nenhum áudio aprovado disponível. Aprove um áudio ou use a aba
                    Locução.
                  </Text>
                ) : (
                  activeAudios.map((audio) => {
                    const selected = selectedAnnouncementAudioId === audio.id;
                    return (
                      <Pressable
                        key={audio.id}
                        onPress={() => setSelectedAnnouncementAudioId(audio.id)}
                        style={[
                          styles.pickerRow,
                          selected && styles.pickerRowSelected,
                        ]}
                      >
                        <Ionicons
                          name={
                            selected
                              ? "radio-button-on"
                              : "radio-button-off"
                          }
                          size={18}
                          color={selected ? colors.danger : "#52525B"}
                        />
                        <View style={styles.queueInfo}>
                          <Text style={styles.queueTitle} numberOfLines={1}>
                            {audio.title}
                          </Text>
                          <Text style={styles.queueArtist} numberOfLines={1}>
                            {audio.creator} ·{" "}
                            {formatDuration(audio.duration_seconds)}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })
                )}
              </ScrollView>
            ) : (
              <ScrollView
                style={styles.modalScrollList}
                showsVerticalScrollIndicator={false}
              >
                <Text style={styles.fieldLabel}>TÍTULO DO AVISO</Text>
                <TextInput
                  value={announcementTitle}
                  onChangeText={setAnnouncementTitle}
                  placeholder="Aviso importante da organização"
                  placeholderTextColor="#52525B"
                  style={styles.modalInput}
                />

                <Text style={styles.fieldLabel}>DESCRIÇÃO / RECADO</Text>
                <TextInput
                  value={announcementMessage}
                  onChangeText={setAnnouncementMessage}
                  placeholder="Opcional"
                  placeholderTextColor="#52525B"
                  style={styles.modalInput}
                />

                {canUseWebRecorder ? (
                  <Pressable
                    onPress={handleToggleWebRecording}
                    style={({ pressed }) => [
                      styles.recordMicBtn,
                      isRecording && styles.recordMicBtnActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons
                      name={isRecording ? "stop-circle" : "mic"}
                      size={18}
                      color={colors.textPrimary}
                    />
                    <Text style={styles.deckBtnText}>
                      {isRecording
                        ? "Parar Gravação"
                        : recordedBase64
                          ? "Gravar Novamente"
                          : "Gravar Microfone"}
                    </Text>
                  </Pressable>
                ) : null}

                <Text style={styles.fieldLabel}>FORMATO</Text>
                <View style={styles.formatRow}>
                  {FORMAT_OPTIONS.map((fmt) => (
                    <Pressable
                      key={fmt}
                      onPress={() => setAnnouncementFormat(fmt)}
                      style={[
                        styles.formatPill,
                        announcementFormat === fmt && styles.formatPillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.formatPillText,
                          announcementFormat === fmt &&
                            styles.formatPillTextActive,
                        ]}
                      >
                        {fmt.toUpperCase()}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={styles.fieldLabel}>ÁUDIO BASE64</Text>
                <TextInput
                  value={recordedBase64}
                  onChangeText={setRecordedBase64}
                  placeholder="data:audio/mp3;base64,... ou string base64"
                  placeholderTextColor="#52525B"
                  multiline
                  style={[styles.modalInput, styles.base64Input]}
                />
              </ScrollView>
            )}

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setLiveModalVisible(false)}
                style={({ pressed }) => [
                  styles.modalCancelButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.modalCancelText}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={handleConfirmLiveAlert}
                disabled={sendingAlert || isRecording}
                style={({ pressed }) => [
                  styles.modalConfirmButton,
                  pressed && styles.pressed,
                  (sendingAlert || isRecording) && styles.disabled,
                ]}
              >
                {sendingAlert ? (
                  <ActivityIndicator color={colors.textPrimary} />
                ) : (
                  <Text style={styles.modalConfirmText}>Transmitir Agora</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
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
    paddingTop: 6,
    paddingBottom: 32,
  },
  guardContainer: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  guardCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 24,
    alignItems: "center",
    gap: 12,
  },
  guardIconBox: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: "#1A1625",
    borderWidth: 1,
    borderColor: "#2C2440",
    alignItems: "center",
    justifyContent: "center",
  },
  guardTitle: {
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: "800",
    textAlign: "center",
  },
  guardSubtitle: {
    color: colors.textSecondary,
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
  },
  guardButton: {
    marginTop: 6,
    height: 46,
    paddingHorizontal: 24,
    backgroundColor: colors.primary,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  guardButtonText: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
  modeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 6,
    marginBottom: 8,
  },
  modeText: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.9,
  },
  modeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  headerLeft: {
    gap: 3,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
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
  headerSeparator: {
    color: "#52525B",
    fontSize: 14,
    fontWeight: "700",
  },
  headerTag: {
    color: "#71717A",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  headerSubtitle: {
    color: "#71717A",
    fontSize: 12,
  },
  backCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  deckCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#1E1E22",
    borderRadius: 16,
    padding: 16,
    gap: 12,
    marginBottom: 14,
  },
  deckTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  deckStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  deckStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  dotDanger: {
    backgroundColor: colors.danger,
  },
  dotSuccess: {
    backgroundColor: colors.success,
  },
  dotAccent: {
    backgroundColor: colors.accent,
  },
  dotMuted: {
    backgroundColor: "#52525B",
  },
  deckStatusText: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.9,
  },
  deckTrackBlock: {
    gap: 3,
  },
  deckTrackTitle: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: "800",
  },
  deckTrackArtist: {
    color: "#71717A",
    fontSize: 12,
  },
  deckControlsRow: {
    flexDirection: "row",
    gap: 10,
  },
  deckPrimaryBtn: {
    flex: 1,
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: colors.primary,
    borderRadius: 12,
  },
  deckPauseBtn: {
    backgroundColor: "#B45309",
  },
  deckSecondaryBtn: {
    flex: 1,
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: "#1C1C21",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
  },
  deckBtnText: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: "700",
  },
  emergencyButton: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: colors.danger,
    borderRadius: 14,
    marginBottom: 18,
  },
  emergencyButtonText: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: "800",
  },
  feedbackBanner: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 18,
  },
  feedbackErrorBorder: {
    borderColor: colors.danger,
  },
  feedbackSuccessBorder: {
    borderColor: colors.success,
  },
  feedbackText: {
    fontSize: 13,
    lineHeight: 18,
  },
  feedbackErrorText: {
    color: "#EF4444",
  },
  feedbackSuccessText: {
    color: "#22C55E",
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
  sectionDivider: {
    height: 1,
    backgroundColor: "#18181B",
    marginVertical: 22,
  },
  subTabsRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 4,
  },
  subTabPill: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#1E1E22",
    alignItems: "center",
    justifyContent: "center",
  },
  subTabPillActive: {
    backgroundColor: "#1F1A2E",
    borderColor: colors.primary,
  },
  subTabText: {
    color: "#71717A",
    fontSize: 12,
    fontWeight: "700",
  },
  subTabTextActive: {
    color: colors.primary,
  },
  queueCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#1E1E22",
    borderRadius: 16,
    overflow: "hidden",
  },
  queueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  queueRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: "#1E1E22",
  },
  queueLeftSlot: {
    width: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  queueIndex: {
    color: "#71717A",
    fontSize: 13,
    fontWeight: "600",
  },
  queueInfo: {
    flex: 1,
    gap: 2,
  },
  queueTitle: {
    color: "#E4E4E7",
    fontSize: 14,
    fontWeight: "700",
  },
  queueTitlePlaying: {
    color: colors.textPrimary,
    fontWeight: "800",
  },
  queueArtist: {
    color: "#71717A",
    fontSize: 12,
  },
  queueRowActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  miniIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: "#1C1C21",
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  newRequestsBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  newRequestsDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.accent,
  },
  newRequestsText: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: "700",
  },
  requestsList: {
    gap: 12,
  },
  requestCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#1E1E22",
    borderRadius: 16,
    padding: 16,
    gap: 14,
  },
  requestTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  avatarCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#231C34",
    borderWidth: 1,
    borderColor: "#362B52",
    alignItems: "center",
    justifyContent: "center",
  },
  requestThumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: "#1A1625",
  },
  avatarText: {
    color: "#C4B5FD",
    fontSize: 12,
    fontWeight: "800",
  },
  requestInfo: {
    flex: 1,
    gap: 2,
  },
  requesterLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 2,
  },
  requesterHandle: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "700",
  },
  requesterMeta: {
    color: "#52525B",
    fontSize: 11,
  },
  requestTitle: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: "800",
  },
  requestArtist: {
    color: "#71717A",
    fontSize: 13,
  },
  requestMessage: {
    marginTop: 6,
    color: colors.textSecondary,
    fontSize: 13,
    fontStyle: "italic",
    lineHeight: 18,
  },
  requestActions: {
    flexDirection: "row",
    gap: 8,
  },
  rejectButton: {
    flex: 1,
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: colors.danger,
    borderRadius: 10,
  },
  approveOnlyButton: {
    flex: 1,
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: colors.success,
    borderRadius: 10,
  },
  approveButton: {
    flex: 1,
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: colors.primary,
    borderRadius: 10,
  },
  actionButtonText: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: "700",
  },
  emptyBox: {
    padding: 20,
    alignItems: "center",
  },
  emptyCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#1E1E22",
    borderRadius: 16,
    padding: 20,
    alignItems: "center",
  },
  emptyText: {
    color: "#71717A",
    fontSize: 13,
    textAlign: "center",
  },
  pressed: {
    opacity: 0.84,
  },
  disabled: {
    opacity: 0.45,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.78)",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  modalCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 20,
  },
  modalTallCard: {
    maxHeight: "82%",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 14,
  },
  modalTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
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
  modalBodyText: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 14,
  },
  modalScrollList: {
    maxHeight: 280,
    marginTop: 10,
    marginBottom: 14,
  },
  emptyModalText: {
    color: "#71717A",
    fontSize: 13,
    textAlign: "center",
    paddingVertical: 18,
    lineHeight: 19,
  },
  pickerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: "#1E1E22",
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  pickerRowSelected: {
    borderColor: colors.danger,
    backgroundColor: "rgba(220, 38, 38, 0.08)",
  },
  addChip: {
    backgroundColor: colors.primary,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  addChipText: {
    color: colors.textPrimary,
    fontSize: 11,
    fontWeight: "700",
  },
  fieldLabel: {
    color: "#71717A",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    marginBottom: 6,
    marginTop: 8,
  },
  modalInput: {
    height: 46,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    color: colors.textPrimary,
    fontSize: 14,
    marginBottom: 6,
  },
  base64Input: {
    height: 76,
    paddingTop: 10,
    textAlignVertical: "top",
  },
  recordMicBtn: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 12,
    marginVertical: 8,
  },
  recordMicBtnActive: {
    backgroundColor: colors.danger,
  },
  formatRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 6,
  },
  formatPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  formatPillActive: {
    borderColor: colors.primary,
    backgroundColor: "#1F1A2E",
  },
  formatPillText: {
    color: "#71717A",
    fontSize: 11,
    fontWeight: "700",
  },
  formatPillTextActive: {
    color: colors.primary,
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  modalCancelButton: {
    flex: 1,
    height: 46,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  modalCancelText: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: "700",
  },
  modalConfirmButton: {
    flex: 1,
    height: 46,
    backgroundColor: colors.danger,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  modalConfirmText: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
});

export default DjPanelScreen;
