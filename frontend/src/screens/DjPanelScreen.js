import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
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

function getInitials(username) {
  const clean = (username || "GN").replace(/^@/, "").trim();
  if (!clean) return "GN";
  return clean.slice(0, 2).toUpperCase();
}

export function DjPanelScreen({ navigation }) {
  const { user, isLocalSession } = useAuth();

  const [pendingRequests, setPendingRequests] = useState([]);
  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [actionFeedback, setActionFeedback] = useState(null);

  // Modal de Aviso ao Vivo (POST /playoutQueue/recorder)
  const [liveModalVisible, setLiveModalVisible] = useState(false);
  const [announcementDuration, setAnnouncementDuration] = useState("30");
  const [sendingAlert, setSendingAlert] = useState(false);

  const loadPanelData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    }
    setError(null);

    try {
      const [audios, playoutQueue] = await Promise.all([
        audioService.getAudios(),
        queueService.getQueue(),
      ]);

      setPendingRequests(audios.filter((item) => item.status === "pending"));
      setQueue(
        playoutQueue.filter(
          (item) => item.status !== "played" && item.status !== "skipped"
        )
      );
    } catch (err) {
      setError(err?.message || "Não foi possível carregar o Painel de Controle.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadPanelData();
  }, [loadPanelData]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadPanelData({ silent: true });
  };

  const handleValidate = async (audioId, approve) => {
    setActionFeedback(null);
    try {
      if (approve) {
        await requestService.approveRequest(audioId);
      } else {
        await requestService.rejectRequest(audioId);
      }
      setPendingRequests((prev) => prev.filter((item) => item.id !== audioId));
      setActionFeedback({
        type: "success",
        text: approve ? "Pedido aprovado com sucesso." : "Pedido rejeitado.",
      });
      loadPanelData({ silent: true });
    } catch (err) {
      const hint =
        err?.status === 401 && isLocalSession
          ? " (A rota PATCH /audios/:id exige JWT do backend.)"
          : "";
      setActionFeedback({
        type: "error",
        text: `${err?.message || "Não foi possível atualizar o pedido."}${hint}`,
      });
    }
  };

  const handleSkipQueueItem = async (queueId) => {
    setActionFeedback(null);
    try {
      await queueService.patchQueueItem(queueId, { status: "skipped" });
      setQueue((prev) => prev.filter((item) => item.id !== queueId));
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

  const handleConfirmLiveAlert = async () => {
    setActionFeedback(null);
    setSendingAlert(true);
    try {
      const duration = Math.max(5, Number(announcementDuration) || 30);
      await queueService.sendUrgentAnnouncement({ duration_seconds: duration });
      setLiveModalVisible(false);
      setActionFeedback({
        type: "success",
        text: `Aviso ao vivo (${duration}s) inserido no topo da transmissão.`,
      });
      loadPanelData({ silent: true });
    } catch (err) {
      setActionFeedback({
        type: "error",
        text: err?.message || "Falha ao acionar aviso ao vivo.",
      });
      setLiveModalVisible(false);
    } finally {
      setSendingAlert(false);
    }
  };

  const modeLabel =
    user?.type === "validator" ? "VALIDATOR MODE" : "DJ MODE";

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
              <View style={styles.liveDot} />
              <Text style={styles.brandWordmark}>
                <Text style={styles.brandGame}>GAME</Text>
                <Text style={styles.brandNight}>NIGHT</Text>
              </Text>
              <Text style={styles.headerSeparator}>·</Text>
              <Text style={styles.headerTag}>DJ PANEL</Text>
            </View>
            <Text style={styles.headerSubtitle}>Painel de Controle</Text>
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

        {/* Botão vermelho de emergência */}
        <Pressable
          onPress={() => setLiveModalVisible(true)}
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
                <Text style={styles.sectionMeta}>
                  {queue.length} {queue.length === 1 ? "música" : "músicas"}
                </Text>
              </View>

              <View style={styles.queueCard}>
                {queue.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Text style={styles.emptyText}>
                      Nenhuma faixa na fila de reprodução.
                    </Text>
                  </View>
                ) : (
                  queue.map((item, index) => {
                    const isPlaying = item.status === "playing";
                    const isLast = index === queue.length - 1;
                    return (
                      <View
                        key={item.id}
                        style={[
                          styles.queueRow,
                          !isLast && styles.queueRowDivider,
                        ]}
                      >
                        <View style={styles.queueLeftSlot}>
                          {isPlaying ? (
                            <EqualizerBars color={colors.primary} size={16} />
                          ) : (
                            <Text style={styles.queueIndex}>
                              {item.position || index + 1}
                            </Text>
                          )}
                        </View>

                        <View style={styles.queueInfo}>
                          <Text
                            style={[
                              styles.queueTitle,
                              isPlaying && styles.queueTitlePlaying,
                            ]}
                            numberOfLines={1}
                          >
                            {item.audio?.title || `Faixa #${item.id}`}
                          </Text>
                          <Text style={styles.queueArtist} numberOfLines={1}>
                            {item.audio?.creator || "GameNight Radio"}
                          </Text>
                        </View>

                        <Text style={styles.queueDuration}>
                          {formatDuration(item.duration_seconds)}
                        </Text>

                        <Pressable
                          onPress={() => handleSkipQueueItem(item.id)}
                          style={({ pressed }) => [
                            styles.skipButton,
                            pressed && styles.pressed,
                          ]}
                          hitSlop={6}
                        >
                          <Ionicons
                            name="play-skip-forward-outline"
                            size={15}
                            color={colors.textSecondary}
                          />
                        </Pressable>
                      </View>
                    );
                  })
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

                    return (
                      <View key={reqItem.id} style={styles.requestCard}>
                        <View style={styles.requestTopRow}>
                          <View style={styles.avatarCircle}>
                            <Text style={styles.avatarText}>
                              {getInitials(requesterLogin)}
                            </Text>
                          </View>

                          <View style={styles.requestInfo}>
                            <View style={styles.requesterLine}>
                              <Text style={styles.requesterHandle}>
                                @{requesterLogin}
                              </Text>
                              <Text style={styles.requesterMeta}>
                                #{reqItem.id}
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
                            onPress={() => handleValidate(reqItem.id, false)}
                            style={({ pressed }) => [
                              styles.rejectButton,
                              pressed && styles.pressed,
                            ]}
                          >
                            <Ionicons
                              name="close"
                              size={16}
                              color={colors.textPrimary}
                            />
                            <Text style={styles.actionButtonText}>
                              Rejeitar
                            </Text>
                          </Pressable>

                          <Pressable
                            onPress={() => handleValidate(reqItem.id, true)}
                            style={({ pressed }) => [
                              styles.approveButton,
                              pressed && styles.pressed,
                            ]}
                          >
                            <Ionicons
                              name="checkmark"
                              size={16}
                              color={colors.textPrimary}
                            />
                            <Text style={styles.actionButtonText}>Aprovar</Text>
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

      {/* Modal de Aviso ao Vivo */}
      <Modal
        visible={liveModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLiveModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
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
              Isso inserirá imediatamente uma entrada prioritária de locução no
              topo da fila de transmissão.
            </Text>

            <Text style={styles.fieldLabel}>DURAÇÃO ESTIMADA (SEGUNDOS)</Text>
            <TextInput
              value={announcementDuration}
              onChangeText={setAnnouncementDuration}
              keyboardType="number-pad"
              placeholder="30"
              placeholderTextColor="#52525B"
              style={styles.modalInput}
            />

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
                disabled={sendingAlert}
                style={({ pressed }) => [
                  styles.modalConfirmButton,
                  pressed && styles.pressed,
                  sendingAlert && styles.disabled,
                ]}
              >
                {sendingAlert ? (
                  <ActivityIndicator color={colors.textPrimary} />
                ) : (
                  <Text style={styles.modalConfirmText}>Acionar Agora</Text>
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
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 32,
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
    marginBottom: 18,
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
  emergencyButton: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: colors.danger,
    borderRadius: 14,
    marginBottom: 22,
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
  sectionMeta: {
    color: "#71717A",
    fontSize: 12,
    fontWeight: "500",
  },
  sectionDivider: {
    height: 1,
    backgroundColor: "#18181B",
    marginVertical: 22,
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
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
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
  queueDuration: {
    color: "#71717A",
    fontSize: 12,
    fontWeight: "500",
  },
  skipButton: {
    width: 32,
    height: 32,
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
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#231C34",
    borderWidth: 1,
    borderColor: "#362B52",
    alignItems: "center",
    justifyContent: "center",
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
    fontSize: 12,
    fontStyle: "italic",
    lineHeight: 17,
  },
  requestActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
  },
  rejectButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.danger,
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
    minWidth: 108,
  },
  approveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.success,
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
    minWidth: 108,
  },
  actionButtonText: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: "700",
  },
  emptyBox: {
    padding: 18,
  },
  emptyCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#1E1E22",
    borderRadius: 16,
    padding: 18,
  },
  emptyText: {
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
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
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
    marginBottom: 16,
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
    marginBottom: 18,
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
  },
  modalCancelButton: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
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
    borderRadius: 12,
    backgroundColor: colors.danger,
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
