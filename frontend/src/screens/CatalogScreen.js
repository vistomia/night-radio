import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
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
import { useIsFocused } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { ErrorState, LoadingState } from "../components";
import useAuth from "../hooks/useAuth";
import audioService from "../services/audioService";
import playlistService from "../services/playlistService";
import queueService from "../services/queueService";
import colors from "../theme/colors";
import { formatDuration, getAudioThumbnail } from "../utils/formatters";

const STATUS_FILTERS = [
  { key: "all", label: "Todos" },
  { key: "active", label: "Aprovados" },
  { key: "pending", label: "Pendentes" },
  { key: "rejected", label: "Rejeitados" },
  { key: "inactive", label: "Inativos" },
];

const STATUS_META = {
  active: {
    label: "Aprovado",
    color: "#22C55E",
    bg: "rgba(22, 163, 74, 0.16)",
  },
  pending: {
    label: "Pendente",
    color: colors.accent,
    bg: "rgba(245, 158, 11, 0.16)",
  },
  rejected: {
    label: "Rejeitado",
    color: "#EF4444",
    bg: "rgba(220, 38, 38, 0.16)",
  },
  inactive: {
    label: "Inativo",
    color: "#71717A",
    bg: "rgba(113, 113, 122, 0.16)",
  },
};

export function CatalogScreen({ navigation }) {
  const { isAuthenticated, canAccessDjPanel, apiUrl } = useAuth();
  const isFocused = useIsFocused();

  const [audios, setAudios] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  // Modal Adicionar Áudio por URL (POST /audios)
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [newUrl, setNewUrl] = useState("");
  const [newMessage, setNewMessage] = useState("");
  const [autoApprove, setAutoApprove] = useState(true);
  const [creatingAudio, setCreatingAudio] = useState(false);
  const [createError, setCreateError] = useState(null);

  // Modal Editar Áudio (PUT /audios/:id)
  const [editTarget, setEditTarget] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editCreator, setEditCreator] = useState("");
  const [editMessage, setEditMessage] = useState("");
  const [editStatus, setEditStatus] = useState("active");
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState(null);

  // Modal Adicionar a uma Playlist
  const [playlistTargetAudio, setPlaylistTargetAudio] = useState(null);
  const [linkingPlaylistId, setLinkingPlaylistId] = useState(null);

  // Modal Excluir Áudio
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [audioList, playlistList] = await Promise.all([
        audioService.getAudios(),
        playlistService.getPlaylists(),
      ]);
      setAudios([...audioList].reverse());
      setPlaylists(playlistList);
    } catch (err) {
      setError(err?.message || "Não foi possível carregar o acervo.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (isFocused && canAccessDjPanel) {
      loadData({ silent: !loading });
    }
  }, [isFocused, canAccessDjPanel, apiUrl, loadData]);

  const filteredAudios = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return audios.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (item.title || "").toLowerCase().includes(q) ||
        (item.creator || "").toLowerCase().includes(q) ||
        (item.message || "").toLowerCase().includes(q) ||
        (item.user_requester?.login || "").toLowerCase().includes(q)
      );
    });
  }, [audios, statusFilter, searchQuery]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadData({ silent: true });
  };

  const handleCreateAudio = async () => {
    setCreateError(null);
    const trimmed = newUrl.trim();
    if (!/^https?:\/\/.+/i.test(trimmed)) {
      setCreateError("Informe uma URL válida começando com http:// ou https://.");
      return;
    }

    setCreatingAudio(true);
    try {
      const created = await audioService.createAudio({
        from_url: trimmed,
        message: newMessage.trim(),
      });
      if (autoApprove && created?.id) {
        await audioService.patchAudio(created.id, { status: "active" });
      }
      setAddModalVisible(false);
      setNewUrl("");
      setNewMessage("");
      setFeedback({
        type: "success",
        text: autoApprove
          ? `“${created?.title || "Faixa"}” importada e aprovada no acervo!`
          : `“${created?.title || "Faixa"}” importada como pendente.`,
      });
      loadData({ silent: true });
    } catch (err) {
      setCreateError(err?.message || "Falha ao importar o áudio.");
    } finally {
      setCreatingAudio(false);
    }
  };

  const handleQuickStatus = async (audio, nextStatus) => {
    setFeedback(null);
    try {
      await audioService.patchAudio(audio.id, { status: nextStatus });
      setFeedback({
        type: "success",
        text: `Status de “${audio.title}” alterado para ${STATUS_META[nextStatus]?.label || nextStatus}.`,
      });
      loadData({ silent: true });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err?.message || "Não foi possível atualizar o status.",
      });
    }
  };

  const handleEnqueue = async (audio) => {
    setFeedback(null);
    try {
      const queue = await queueService.getQueue();
      const maxPos = queue.reduce(
        (max, item) => Math.max(max, Number(item.position) || 0),
        0
      );
      await queueService.addToQueue({
        audio_id: audio.id,
        position: maxPos + 1,
        duration_seconds: Math.max(1, Number(audio.duration_seconds) || 1),
      });
      setFeedback({
        type: "success",
        text: `“${audio.title}” adicionada na posição ${maxPos + 1} da fila.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err?.message || "Não foi possível enfileirar a faixa.",
      });
    }
  };

  const openEditModal = (audio) => {
    setEditTarget(audio);
    setEditTitle(audio.title || "");
    setEditCreator(audio.creator || "");
    setEditMessage(audio.message || "");
    setEditStatus(audio.status || "active");
    setEditError(null);
  };

  const handleSaveEdit = async () => {
    if (!editTarget) return;
    setEditError(null);
    if (!editTitle.trim()) {
      setEditError("Informe um título para o áudio.");
      return;
    }

    setSavingEdit(true);
    try {
      await audioService.updateAudio(editTarget.id, {
        title: editTitle.trim(),
        path: editTarget.path,
        duration_seconds: Math.max(0, Number(editTarget.duration_seconds) || 0),
        type: editTarget.type || "mp3",
        from_url: editTarget.from_url,
        creator: editCreator.trim() || "Desconhecido",
        other_details: editTarget.other_details || "{}",
        message: editMessage.trim(),
        status: editStatus,
      });
      setEditTarget(null);
      setFeedback({
        type: "success",
        text: "Detalhes do áudio atualizados.",
      });
      loadData({ silent: true });
    } catch (err) {
      setEditError(err?.message || "Não foi possível salvar as alterações.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleLinkToPlaylist = async (playlist) => {
    if (!playlistTargetAudio) return;
    setLinkingPlaylistId(playlist.id);
    setFeedback(null);
    try {
      await playlistService.linkAudio(playlist.id, playlistTargetAudio.id);
      setFeedback({
        type: "success",
        text: `“${playlistTargetAudio.title}” adicionada à playlist “${playlist.title}”.`,
      });
      setPlaylistTargetAudio(null);
      loadData({ silent: true });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err?.message || "Não foi possível adicionar à playlist.",
      });
    } finally {
      setLinkingPlaylistId(null);
    }
  };

  const handleDeleteAudio = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      await audioService.deleteAudio(deleteTarget.id);
      setFeedback({
        type: "success",
        text: `“${deleteTarget.title}” removida do acervo.`,
      });
      setDeleteTarget(null);
      loadData({ silent: true });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err?.message || "Não foi possível excluir o áudio.",
      });
    } finally {
      setDeleting(false);
    }
  };

  if (!isAuthenticated || !canAccessDjPanel) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top"]}>
        <View style={styles.guardContainer}>
          <View style={styles.guardCard}>
            <Ionicons name="musical-notes-outline" size={28} color={colors.primary} />
            <Text style={styles.guardTitle}>Gestão de Acervo Restrita</Text>
            <Text style={styles.guardSubtitle}>
              Entre com uma conta Validador ou Admin para gerenciar os áudios da
              rádio.
            </Text>
            <Pressable
              onPress={() =>
                navigation.navigate(isAuthenticated ? "CONTA" : "ENTRAR")
              }
              style={styles.primaryBtnCompact}
            >
              <Text style={styles.primaryBtnText}>
                {isAuthenticated ? "Ver conta" : "Fazer login"}
              </Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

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
        <View style={styles.topBar}>
          <View style={styles.headerLeft}>
            <View style={styles.brandRow}>
              <View style={styles.liveDot} />
              <Text style={styles.brandWordmark}>
                <Text style={styles.brandGame}>GAME</Text>
                <Text style={styles.brandNight}>NIGHT</Text>
              </Text>
              <Text style={styles.headerSeparator}>·</Text>
              <Text style={styles.headerTag}>ACERVO</Text>
            </View>
            <Text style={styles.headerSubtitle}>
              {audios.length} {audios.length === 1 ? "áudio" : "áudios"} na biblioteca
            </Text>
          </View>

          <Pressable
            onPress={() => {
              setCreateError(null);
              setAddModalVisible(true);
            }}
            style={({ pressed }) => [
              styles.addButton,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="add" size={16} color={colors.textPrimary} />
            <Text style={styles.addButtonText}>Importar</Text>
          </Pressable>
        </View>

        <View style={styles.searchWrapper}>
          <Ionicons name="search" size={18} color="#52525B" />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Buscar título, artista ou solicitante..."
            placeholderTextColor="#52525B"
            style={styles.searchInput}
          />
          {searchQuery.length > 0 ? (
            <Pressable onPress={() => setSearchQuery("")} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color="#52525B" />
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filtersRow}
        >
          {STATUS_FILTERS.map((filter) => {
            const active = statusFilter === filter.key;
            return (
              <Pressable
                key={filter.key}
                onPress={() => setStatusFilter(filter.key)}
                style={[styles.filterPill, active && styles.filterPillActive]}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    active && styles.filterPillTextActive,
                  ]}
                >
                  {filter.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {feedback ? (
          <View
            style={[
              styles.feedbackBanner,
              feedback.type === "error"
                ? styles.feedbackErrorBorder
                : styles.feedbackSuccessBorder,
            ]}
          >
            <Text
              style={[
                styles.feedbackText,
                feedback.type === "error"
                  ? styles.feedbackErrorText
                  : styles.feedbackSuccessText,
              ]}
            >
              {feedback.text}
            </Text>
          </View>
        ) : null}

        {loading ? (
          <LoadingState message="Carregando biblioteca de áudios..." />
        ) : error ? (
          <ErrorState
            title="Sem conexão com o servidor"
            message={error}
            onRetry={() => loadData()}
          />
        ) : filteredAudios.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              Nenhum áudio encontrado para este filtro.
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {filteredAudios.map((audio) => {
              const statusMeta =
                STATUS_META[audio.status] || STATUS_META.pending;
              const thumb = getAudioThumbnail(audio);
              return (
                <View key={audio.id} style={styles.audioCard}>
                  <View style={styles.audioTopRow}>
                    {thumb ? (
                      <Image
                        source={{ uri: thumb }}
                        style={styles.thumbImg}
                        resizeMode="cover"
                      />
                    ) : (
                      <View style={styles.thumbPlaceholder}>
                        <Ionicons
                          name="musical-note"
                          size={20}
                          color={colors.primary}
                        />
                      </View>
                    )}

                    <View style={styles.flex}>
                      <View style={styles.titleRow}>
                        <Text style={styles.audioTitle} numberOfLines={1}>
                          {audio.title || audio.from_url}
                        </Text>
                        <View
                          style={[
                            styles.statusBadge,
                            { backgroundColor: statusMeta.bg },
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusBadgeText,
                              { color: statusMeta.color },
                            ]}
                          >
                            {statusMeta.label}
                          </Text>
                        </View>
                      </View>

                      <Text style={styles.audioArtist} numberOfLines={1}>
                        {audio.creator || "Desconhecido"} ·{" "}
                        {formatDuration(audio.duration_seconds)} · #{audio.id}
                      </Text>

                      {audio.user_requester?.login ? (
                        <Text style={styles.metaSmall} numberOfLines={1}>
                          Pedido por @{audio.user_requester.login}
                          {audio.user_validator?.login
                            ? ` · Validado por @${audio.user_validator.login}`
                            : ""}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  <View style={styles.actionsRow}>
                    {audio.status === "active" ? (
                      <Pressable
                        onPress={() => handleEnqueue(audio)}
                        style={({ pressed }) => [
                          styles.actionChipPrimary,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Ionicons
                          name="list"
                          size={13}
                          color={colors.textPrimary}
                        />
                        <Text style={styles.actionChipPrimaryText}>+ Fila</Text>
                      </Pressable>
                    ) : (
                      <Pressable
                        onPress={() => handleQuickStatus(audio, "active")}
                        style={({ pressed }) => [
                          styles.actionChipSuccess,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Ionicons
                          name="checkmark"
                          size={13}
                          color={colors.textPrimary}
                        />
                        <Text style={styles.actionChipPrimaryText}>Aprovar</Text>
                      </Pressable>
                    )}

                    <Pressable
                      onPress={() => setPlaylistTargetAudio(audio)}
                      style={({ pressed }) => [
                        styles.actionChipNeutral,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name="albums-outline"
                        size={13}
                        color={colors.textSecondary}
                      />
                      <Text style={styles.actionChipNeutralText}>Playlist</Text>
                    </Pressable>

                    <Pressable
                      onPress={() => openEditModal(audio)}
                      style={({ pressed }) => [
                        styles.iconActionBtn,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name="create-outline"
                        size={15}
                        color={colors.textSecondary}
                      />
                    </Pressable>

                    <Pressable
                      onPress={() => setDeleteTarget(audio)}
                      style={({ pressed }) => [
                        styles.iconActionBtn,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={15}
                        color="#EF4444"
                      />
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Modal Importar Áudio (POST /audios) */}
      <Modal
        visible={addModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setAddModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.flex}>
                <Text style={styles.modalTitle}>Importar Áudio</Text>
                <Text style={styles.modalSubtitle}>
                  Baixa automaticamente via YouTube / URL no servidor
                </Text>
              </View>
              <Pressable
                onPress={() => setAddModalVisible(false)}
                style={styles.modalCloseButton}
              >
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <Text style={styles.fieldLabel}>URL DO ÁUDIO / YOUTUBE</Text>
            <TextInput
              value={newUrl}
              onChangeText={setNewUrl}
              placeholder="https://youtube.com/watch?v=..."
              placeholderTextColor="#52525B"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              style={styles.modalInput}
            />

            <Text style={styles.fieldLabel}>OBSERVAÇÃO (OPCIONAL)</Text>
            <TextInput
              value={newMessage}
              onChangeText={setNewMessage}
              placeholder="ex: Vinheta de abertura"
              placeholderTextColor="#52525B"
              style={styles.modalInput}
            />

            <Pressable
              onPress={() => setAutoApprove((prev) => !prev)}
              style={styles.checkboxRow}
            >
              <Ionicons
                name={autoApprove ? "checkbox" : "square-outline"}
                size={20}
                color={autoApprove ? colors.primary : "#71717A"}
              />
              <Text style={styles.checkboxLabel}>
                Aprovar automaticamente após importar
              </Text>
            </Pressable>

            {createError ? (
              <Text style={styles.modalError}>{createError}</Text>
            ) : null}

            <Pressable
              onPress={handleCreateAudio}
              disabled={creatingAudio}
              style={[
                styles.primaryButton,
                creatingAudio && styles.disabled,
              ]}
            >
              {creatingAudio ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator color={colors.textPrimary} />
                  <Text style={styles.primaryBtnText}>Baixando faixa...</Text>
                </View>
              ) : (
                <Text style={styles.primaryBtnText}>Importar Áudio</Text>
              )}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal Editar Áudio (PUT /audios/:id) */}
      <Modal
        visible={Boolean(editTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setEditTarget(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Editar Áudio</Text>
              <Pressable
                onPress={() => setEditTarget(null)}
                style={styles.modalCloseButton}
              >
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <Text style={styles.fieldLabel}>TÍTULO</Text>
            <TextInput
              value={editTitle}
              onChangeText={setEditTitle}
              style={styles.modalInput}
            />

            <Text style={styles.fieldLabel}>ARTISTA / CANAL</Text>
            <TextInput
              value={editCreator}
              onChangeText={setEditCreator}
              style={styles.modalInput}
            />

            <Text style={styles.fieldLabel}>RECADO / NOTA</Text>
            <TextInput
              value={editMessage}
              onChangeText={setEditMessage}
              style={styles.modalInput}
            />

            <Text style={styles.fieldLabel}>STATUS</Text>
            <View style={styles.statusChoicesRow}>
              {["active", "pending", "rejected", "inactive"].map((st) => (
                <Pressable
                  key={st}
                  onPress={() => setEditStatus(st)}
                  style={[
                    styles.statusChoicePill,
                    editStatus === st && styles.statusChoicePillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusChoiceText,
                      editStatus === st && styles.statusChoiceTextActive,
                    ]}
                  >
                    {STATUS_META[st].label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {editError ? (
              <Text style={styles.modalError}>{editError}</Text>
            ) : null}

            <Pressable
              onPress={handleSaveEdit}
              disabled={savingEdit}
              style={[styles.primaryButton, savingEdit && styles.disabled]}
            >
              {savingEdit ? (
                <ActivityIndicator color={colors.textPrimary} />
              ) : (
                <Text style={styles.primaryBtnText}>Salvar Alterações</Text>
              )}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal Escolher Playlist para Vincular */}
      <Modal
        visible={Boolean(playlistTargetAudio)}
        transparent
        animationType="fade"
        onRequestClose={() => setPlaylistTargetAudio(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.flex}>
                <Text style={styles.modalTitle}>Adicionar à Playlist</Text>
                <Text style={styles.modalSubtitle} numberOfLines={1}>
                  {playlistTargetAudio?.title}
                </Text>
              </View>
              <Pressable
                onPress={() => setPlaylistTargetAudio(null)}
                style={styles.modalCloseButton}
              >
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <ScrollView style={styles.modalList}>
              {playlists.length === 0 ? (
                <Text style={styles.emptyText}>
                  Crie uma playlist primeiro na aba Playlists.
                </Text>
              ) : (
                playlists.map((pl) => (
                  <Pressable
                    key={pl.id}
                    onPress={() => handleLinkToPlaylist(pl)}
                    disabled={linkingPlaylistId === pl.id}
                    style={({ pressed }) => [
                      styles.playlistPickRow,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.flex}>
                      <Text style={styles.audioTitle} numberOfLines={1}>
                        {pl.title}
                      </Text>
                      <Text style={styles.audioArtist} numberOfLines={1}>
                        {pl.audioPlaylists?.length || 0} faixas
                      </Text>
                    </View>
                    {linkingPlaylistId === pl.id ? (
                      <ActivityIndicator color={colors.primary} size="small" />
                    ) : (
                      <Ionicons
                        name="add-circle"
                        size={20}
                        color={colors.primary}
                      />
                    )}
                  </Pressable>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Modal Confirmar Exclusão */}
      <Modal
        visible={Boolean(deleteTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteTarget(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Excluir Áudio</Text>
            <Text style={styles.deleteBody}>
              Remover “{deleteTarget?.title}” permanentemente do acervo?
            </Text>
            <View style={styles.deleteActions}>
              <Pressable
                onPress={() => setDeleteTarget(null)}
                style={styles.cancelBtn}
              >
                <Text style={styles.cancelBtnText}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={handleDeleteAudio}
                disabled={deleting}
                style={[styles.dangerBtn, deleting && styles.disabled]}
              >
                {deleting ? (
                  <ActivityIndicator color={colors.textPrimary} />
                ) : (
                  <Text style={styles.primaryBtnText}>Excluir</Text>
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
    paddingTop: 12,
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
  guardTitle: {
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: "800",
  },
  guardSubtitle: {
    color: colors.textSecondary,
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
  },
  primaryBtnCompact: {
    marginTop: 6,
    height: 44,
    paddingHorizontal: 22,
    backgroundColor: colors.primary,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: "700",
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
    backgroundColor: colors.accent,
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
  addButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  addButtonText: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: "700",
  },
  searchWrapper: {
    height: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 14,
    height: "100%",
  },
  filtersRow: {
    gap: 8,
    paddingBottom: 14,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#1E1E22",
  },
  filterPillActive: {
    backgroundColor: "#1F1A2E",
    borderColor: colors.primary,
  },
  filterPillText: {
    color: "#71717A",
    fontSize: 12,
    fontWeight: "700",
  },
  filterPillTextActive: {
    color: colors.primary,
  },
  feedbackBanner: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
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
  list: {
    gap: 12,
  },
  audioCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#1E1E22",
    borderRadius: 16,
    padding: 14,
    gap: 12,
  },
  audioTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  thumbImg: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: "#1A1625",
  },
  thumbPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: "#1A1625",
    borderWidth: 1,
    borderColor: "#2C2440",
    alignItems: "center",
    justifyContent: "center",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  audioTitle: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: "800",
  },
  audioArtist: {
    color: "#71717A",
    fontSize: 12,
    marginTop: 2,
  },
  metaSmall: {
    color: "#52525B",
    fontSize: 11,
    marginTop: 2,
  },
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: "700",
  },
  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  actionChipPrimary: {
    flex: 1,
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: colors.primary,
    borderRadius: 9,
  },
  actionChipSuccess: {
    flex: 1,
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: colors.success,
    borderRadius: 9,
  },
  actionChipPrimaryText: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: "700",
  },
  actionChipNeutral: {
    flex: 1,
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 9,
  },
  actionChipNeutralText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  iconActionBtn: {
    width: 36,
    height: 36,
    borderRadius: 9,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#1E1E22",
    borderRadius: 16,
    padding: 24,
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
    opacity: 0.55,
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
  modalHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 14,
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
  checkboxRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginVertical: 10,
  },
  checkboxLabel: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: "600",
  },
  statusChoicesRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 10,
  },
  statusChoicePill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statusChoicePillActive: {
    borderColor: colors.primary,
    backgroundColor: "#1F1A2E",
  },
  statusChoiceText: {
    color: "#71717A",
    fontSize: 12,
    fontWeight: "700",
  },
  statusChoiceTextActive: {
    color: colors.primary,
  },
  modalError: {
    color: "#EF4444",
    fontSize: 13,
    marginBottom: 10,
  },
  primaryButton: {
    height: 48,
    backgroundColor: colors.primary,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  modalList: {
    maxHeight: 280,
  },
  playlistPickRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: "#1E1E22",
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  deleteBody: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 10,
    marginBottom: 18,
  },
  deleteActions: {
    flexDirection: "row",
    gap: 10,
  },
  cancelBtn: {
    flex: 1,
    height: 44,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnText: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: "700",
  },
  dangerBtn: {
    flex: 1,
    height: 44,
    backgroundColor: colors.danger,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
});

export default CatalogScreen;
