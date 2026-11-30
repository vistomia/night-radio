import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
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
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { EqualizerBars, ErrorState, LoadingState } from "../components";
import useAuth from "../hooks/useAuth";
import audioService from "../services/audioService";
import queueService from "../services/queueService";
import requestService from "../services/requestService";
import colors from "../theme/colors";

function formatDuration(totalSeconds) {
  if (typeof totalSeconds !== "number" || Number.isNaN(totalSeconds) || totalSeconds < 0) {
    return "0:00";
  }
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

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
  const { user, isLocalSession } = useAuth();

  const [currentPlayout, setCurrentPlayout] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [myRequests, setMyRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const [searchQuery, setSearchQuery] = useState("");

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
        const [currentResult, audiosResult] = await Promise.allSettled([
          queueService.getCurrentPlayout(),
          audioService.getAudios(),
        ]);

        if (currentResult.status === "fulfilled") {
          setCurrentPlayout(currentResult.value);
        } else if (currentResult.reason?.status === 404) {
          setCurrentPlayout(null);
        } else if (audiosResult.status === "rejected") {
          throw currentResult.reason;
        } else {
          setCurrentPlayout(null);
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
            setMyRequests(requests);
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
    loadListenerData();
  }, [loadListenerData]);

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
      const localHint =
        err?.status === 401 && isLocalSession
          ? " Faça login com JWT assim que /auth/login estiver ativo no backend."
          : "";
      setSubmitFeedback({
        type: "error",
        text: `${err?.message || "Não foi possível enviar o pedido."}${localHint}`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const nowPlayingTitle =
    currentPlayout?.audio?.title ||
    (currentPlayout ? `Faixa #${currentPlayout.id}` : "Nenhuma faixa no ar");
  const nowPlayingArtist =
    currentPlayout?.audio?.creator || "GameNight Radio";
  const totalDuration = currentPlayout?.duration_seconds ?? 0;
  const elapsedSeconds = currentPlayout ? Math.floor(totalDuration * 0.35) : 0;
  const progressPercent = currentPlayout ? 35 : 0;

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
            <View style={styles.liveDot} />
            <Text style={styles.brandWordmark}>
              <Text style={styles.brandGame}>GAME</Text>
              <Text style={styles.brandNight}>NIGHT</Text>
            </Text>
          </View>

          <Pressable
            onPress={() => navigation.navigate("LOGIN")}
            style={({ pressed }) => [
              styles.backCircle,
              pressed && styles.pressed,
            ]}
            hitSlop={8}
          >
            <Ionicons
              name="chevron-back"
              size={18}
              color={colors.textSecondary}
            />
          </Pressable>
        </View>

        {/* Capa / Player "No Ar" */}
        <View style={styles.artworkCard}>
          <View style={styles.artworkPlaceholder}>
            <View style={styles.artworkDisc}>
              <Ionicons
                name="musical-notes"
                size={44}
                color={currentPlayout ? colors.primary : "#27272A"}
              />
            </View>
          </View>

          <View style={styles.artworkEqualizer}>
            <EqualizerBars
              color={currentPlayout ? colors.accent : "#52525B"}
              size={22}
            />
          </View>
        </View>

        <View style={styles.trackMetaSection}>
          <Text style={styles.trackTitle} numberOfLines={2}>
            {nowPlayingTitle}
          </Text>
          <Text style={styles.trackArtist} numberOfLines={1}>
            {nowPlayingArtist}
          </Text>

          <View style={styles.playingPill}>
            <View
              style={[
                styles.playingPillDot,
                !currentPlayout && styles.playingPillDotMuted,
              ]}
            />
            <Text
              style={[
                styles.playingPillText,
                !currentPlayout && styles.playingPillTextMuted,
              ]}
            >
              {currentPlayout
                ? "TOCANDO AGORA NA GAMENIGHT"
                : "AGUARDANDO TRANSMISSÃO"}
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
              placeholder="Qual música você quer ouvir?"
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
              filteredCatalog.map((song) => (
                <View key={song.id} style={styles.songCard}>
                  <View style={styles.songThumb}>
                    <Ionicons
                      name="musical-note"
                      size={20}
                      color={colors.primary}
                    />
                  </View>
                  <View style={styles.songInfo}>
                    <Text style={styles.songTitle} numberOfLines={1}>
                      {song.title || "Música sem título"}
                    </Text>
                    <Text style={styles.songArtist} numberOfLines={1}>
                      {song.creator || song.from_url}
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
              ))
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

        {/* MEUS PEDIDOS igual à Imagem 3 */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>MEUS PEDIDOS</Text>
            <Text style={styles.sectionCount}>
              {myRequests.length}{" "}
              {myRequests.length === 1 ? "pedido" : "pedidos"}
            </Text>
          </View>

          {myRequests.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyCardText}>
                Você ainda não enviou pedidos nesta sessão.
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
                        {item.creator || item.message || "Pedido enviado"}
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
                    Cole o link da faixa e mande um recado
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

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>LINK DA MÚSICA (URL)</Text>
              <TextInput
                value={requestUrl}
                onChangeText={setRequestUrl}
                placeholder="https://youtube.com/watch?v=..."
                placeholderTextColor="#52525B"
                autoCapitalize="none"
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
              <Text style={styles.modalErrorText}>{submitFeedback.text}</Text>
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
                <ActivityIndicator color={colors.textPrimary} />
              ) : (
                <Text style={styles.modalSubmitText}>Enviar Pedido</Text>
              )}
            </Pressable>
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
    marginBottom: 18,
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
  artworkEqualizer: {
    position: "absolute",
    right: 16,
    bottom: 16,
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
  playingPillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.accent,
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
  emptyRequestCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: "dashed",
    borderRadius: 14,
    padding: 14,
  },
  songThumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: "#1B1826",
    borderWidth: 1,
    borderColor: "#2B2540",
    alignItems: "center",
    justifyContent: "center",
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
    fontWeight: "500",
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
  myRequestCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#1E1E22",
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  statusAccentBar: {
    width: 3,
    height: 36,
    borderRadius: 2,
  },
  statusPill: {
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  emptyCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#1E1E22",
    borderRadius: 14,
    padding: 16,
  },
  emptyCardText: {
    color: "#71717A",
    fontSize: 13,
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
    minHeight: 48,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: colors.textPrimary,
    fontSize: 14,
  },
  modalTextArea: {
    minHeight: 82,
    textAlignVertical: "top",
  },
  modalErrorText: {
    color: colors.danger,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 12,
  },
  modalSubmitButton: {
    height: 48,
    backgroundColor: colors.primary,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  modalSubmitText: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: "700",
  },
});

export default ListenerScreen;
