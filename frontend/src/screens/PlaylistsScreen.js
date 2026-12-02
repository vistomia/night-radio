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
import requestService from "../services/requestService";
import colors from "../theme/colors";
import { formatDuration, getAudioThumbnail } from "../utils/formatters";

export function PlaylistsScreen({ navigation }) {
  const { isAuthenticated, canAccessDjPanel, apiUrl } = useAuth();
  const isFocused = useIsFocused();

  const [playlists, setPlaylists] = useState([]);
  const [allAudios, setAllAudios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");

  // Detalhes da playlist selecionada
  const [selectedPlaylist, setSelectedPlaylist] = useState(null);
  const [enqueuingPlaylist, setEnqueuingPlaylist] = useState(false);

  // Modal Criar / Editar Playlist
  const [formModalVisible, setFormModalVisible] = useState(false);
  const [editingPlaylist, setEditingPlaylist] = useState(null);
  const [formTitle, setFormTitle] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formPhoto, setFormPhoto] = useState("");
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState(null);

  // Modal Vincular Áudio à Playlist
  const [linkModalVisible, setLinkModalVisible] = useState(false);
  const [linkSearch, setLinkSearch] = useState("");
  const [linkingAudioId, setLinkingAudioId] = useState(null);

  // Modal Confirmar Exclusão
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    }
    setError(null);

    try {
      const [playlistData, audioData] = await Promise.all([
        playlistService.getPlaylists(),
        audioService.getAudios(),
      ]);
      setPlaylists(playlistData);
      setAllAudios(audioData);

      setSelectedPlaylist((prev) => {
        if (!prev) return null;
        return playlistData.find((p) => p.id === prev.id) || null;
      });
    } catch (err) {
      setError(err?.message || "Não foi possível carregar as playlists.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (isFocused) {
      loadData({ silent: !loading });
    }
  }, [isFocused, apiUrl, loadData]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadData({ silent: true });
  };

  const filteredPlaylists = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return playlists;
    return playlists.filter(
      (pl) =>
        (pl.title || "").toLowerCase().includes(q) ||
        (pl.description || "").toLowerCase().includes(q)
    );
  }, [playlists, searchQuery]);

  const sortedTracks = useCallback((playlist) => {
    const items = Array.isArray(playlist?.audioPlaylists)
      ? playlist.audioPlaylists
      : [];
    return [...items]
      .filter((entry) => entry?.audio)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  }, []);

  const openCreateModal = () => {
    setEditingPlaylist(null);
    setFormTitle("");
    setFormDescription("");
    setFormPhoto("");
    setFormError(null);
    setFormModalVisible(true);
  };

  const openEditModal = (playlist) => {
    setEditingPlaylist(playlist);
    setFormTitle(playlist.title || "");
    setFormDescription(playlist.description || "");
    setFormPhoto(playlist.photo || "");
    setFormError(null);
    setFormModalVisible(true);
  };

  const handleSavePlaylist = async () => {
    setFormError(null);
    if (!formTitle.trim()) {
      setFormError("Informe o título da playlist.");
      return;
    }

    setSavingForm(true);
    try {
      if (editingPlaylist) {
        const updated = await playlistService.patchPlaylist(editingPlaylist.id, {
          title: formTitle.trim(),
          description: formDescription.trim(),
          photo: formPhoto.trim() ? formPhoto.trim() : null,
        });
        setFeedback({
          type: "success",
          text: `Playlist “${updated.title}” atualizada.`,
        });
      } else {
        const created = await playlistService.createPlaylist({
          title: formTitle,
          description: formDescription,
          photo: formPhoto || null,
        });
        setFeedback({
          type: "success",
          text: `Playlist “${created.title}” criada.`,
        });
      }
      setFormModalVisible(false);
      loadData({ silent: true });
    } catch (err) {
      setFormError(err?.message || "Não foi possível salvar a playlist.");
    } finally {
      setSavingForm(false);
    }
  };

  const handleDeletePlaylist = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      await playlistService.deletePlaylist(deleteTarget.id);
      if (selectedPlaylist?.id === deleteTarget.id) {
        setSelectedPlaylist(null);
      }
      setFeedback({
        type: "success",
        text: `Playlist “${deleteTarget.title}” removida.`,
      });
      setDeleteTarget(null);
      loadData({ silent: true });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err?.message || "Não foi possível excluir a playlist.",
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleLinkAudio = async (audio) => {
    if (!selectedPlaylist) return;
    setLinkingAudioId(audio.id);
    setFeedback(null);
    try {
      const updated = await playlistService.linkAudio(
        selectedPlaylist.id,
        audio.id
      );
      setSelectedPlaylist(updated);
      setFeedback({
        type: "success",
        text: `“${audio.title}” adicionada à playlist.`,
      });
      setLinkModalVisible(false);
      loadData({ silent: true });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err?.message || "Não foi possível vincular o áudio.",
      });
    } finally {
      setLinkingAudioId(null);
    }
  };

  const handleUnlinkAudio = async (playlistId, audioId) => {
    setFeedback(null);
    try {
      const updated = await playlistService.unlinkAudio(playlistId, audioId);
      setSelectedPlaylist(updated);
      setFeedback({
        type: "success",
        text: "Faixa removida da playlist.",
      });
      loadData({ silent: true });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err?.message || "Não foi possível remover a faixa da playlist.",
      });
    }
  };

  const handleEnqueueWholePlaylist = async (playlist) => {
    const tracks = sortedTracks(playlist)
      .map((t) => t.audio)
      .filter((audio) => audio && audio.status === "active");

    if (tracks.length === 0) {
      setFeedback({
        type: "error",
        text: "Esta playlist não possui faixas aprovadas para enfileirar.",
      });
      return;
    }

    setEnqueuingPlaylist(true);
    setFeedback(null);
    try {
      const currentQueue = await queueService.getQueue();
      let nextPos =
        currentQueue.reduce(
          (max, item) => Math.max(max, Number(item.position) || 0),
          0
        ) + 1;

      for (const audio of tracks) {
        await queueService.addToQueue({
          audio_id: audio.id,
          position: nextPos,
          duration_seconds: Math.max(1, Number(audio.duration_seconds) || 1),
        });
        nextPos += 1;
      }

      setFeedback({
        type: "success",
        text: `${tracks.length} ${tracks.length === 1 ? "faixa adicionada" : "faixas adicionadas"} à fila de reprodução!`,
      });
      setSelectedPlaylist(null);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err?.message || "Falha ao enfileirar playlist.",
      });
    } finally {
      setEnqueuingPlaylist(false);
    }
  };

  const handleRequestTrack = async (audio) => {
    if (!isAuthenticated) {
      setSelectedPlaylist(null);
      navigation.navigate("ENTRAR");
      return;
    }
    setFeedback(null);
    try {
      await requestService.createRequest({
        from_url: audio.from_url,
        message: `Pedido da playlist ${selectedPlaylist?.title || ""}`.trim(),
      });
      setFeedback({
        type: "success",
        text: `Pedido de “${audio.title}” enviado para a mesa do DJ!`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err?.message || "Não foi possível pedir esta música.",
      });
    }
  };

  const availableAudiosForLink = useMemo(() => {
    const q = linkSearch.trim().toLowerCase();
    return allAudios.filter((audio) => {
      if (audio.status !== "active") return false;
      if (!q) return true;
      return (
        (audio.title || "").toLowerCase().includes(q) ||
        (audio.creator || "").toLowerCase().includes(q)
      );
    });
  }, [allAudios, linkSearch]);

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
        {/* Top Bar no mesmo formato Figma */}
        <View style={styles.topBar}>
          <View style={styles.headerLeft}>
            <View style={styles.brandRow}>
              <View style={styles.liveDot} />
              <Text style={styles.brandWordmark}>
                <Text style={styles.brandGame}>GAME</Text>
                <Text style={styles.brandNight}>NIGHT</Text>
              </Text>
              <Text style={styles.headerSeparator}>·</Text>
              <Text style={styles.headerTag}>PLAYLISTS</Text>
            </View>
            <Text style={styles.headerSubtitle}>
              Coleções curadas da rádio do evento
            </Text>
          </View>

          {canAccessDjPanel ? (
            <Pressable
              onPress={openCreateModal}
              style={({ pressed }) => [
                styles.createButton,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="add" size={16} color={colors.textPrimary} />
              <Text style={styles.createButtonText}>Nova</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.searchWrapper}>
          <Ionicons name="search" size={18} color="#52525B" />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Buscar playlists..."
            placeholderTextColor="#52525B"
            style={styles.searchInput}
          />
          {searchQuery.length > 0 ? (
            <Pressable onPress={() => setSearchQuery("")} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color="#52525B" />
            </Pressable>
          ) : null}
        </View>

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
          <LoadingState message="Carregando playlists..." />
        ) : error ? (
          <ErrorState
            title="Sem conexão com o servidor"
            message={error}
            onRetry={() => loadData()}
          />
        ) : filteredPlaylists.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconBox}>
              <Ionicons
                name="albums-outline"
                size={26}
                color={colors.primary}
              />
            </View>
            <Text style={styles.emptyTitle}>Nenhuma playlist encontrada</Text>
            <Text style={styles.emptySubtitle}>
              {canAccessDjPanel
                ? "Crie uma playlist para organizar blocos musicais e enfileirar com 1 toque."
                : "A equipe da GameNight ainda não publicou playlists."}
            </Text>
            {canAccessDjPanel ? (
              <Pressable
                onPress={openCreateModal}
                style={({ pressed }) => [
                  styles.emptyActionBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.emptyActionText}>+ Criar Playlist</Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <View style={styles.list}>
            {filteredPlaylists.map((playlist) => {
              const tracks = sortedTracks(playlist);
              const totalSec = tracks.reduce(
                (acc, t) => acc + (Number(t.audio?.duration_seconds) || 0),
                0
              );
              const hasPhoto =
                typeof playlist.photo === "string" &&
                /^https?:\/\//i.test(playlist.photo);

              return (
                <Pressable
                  key={playlist.id}
                  onPress={() => setSelectedPlaylist(playlist)}
                  style={({ pressed }) => [
                    styles.playlistCard,
                    pressed && styles.pressed,
                  ]}
                >
                  {hasPhoto ? (
                    <Image
                      source={{ uri: playlist.photo }}
                      style={styles.playlistCover}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={styles.playlistCoverPlaceholder}>
                      <Ionicons
                        name="disc-outline"
                        size={26}
                        color={colors.primary}
                      />
                    </View>
                  )}

                  <View style={styles.playlistInfo}>
                    <Text style={styles.playlistTitle} numberOfLines={1}>
                      {playlist.title}
                    </Text>
                    <Text style={styles.playlistDesc} numberOfLines={2}>
                      {playlist.description || "Sem descrição"}
                    </Text>
                    <View style={styles.playlistMetaRow}>
                      <Text style={styles.playlistMetaText}>
                        {tracks.length}{" "}
                        {tracks.length === 1 ? "faixa" : "faixas"}
                      </Text>
                      {totalSec > 0 ? (
                        <Text style={styles.playlistMetaText}>
                          · {formatDuration(totalSec)}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color="#52525B"
                  />
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Modal Detalhes da Playlist */}
      <Modal
        visible={Boolean(selectedPlaylist)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedPlaylist(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, styles.modalTallCard]}>
            {selectedPlaylist ? (
              <>
                <View style={styles.modalHeader}>
                  <View style={styles.flex}>
                    <Text style={styles.modalTitle} numberOfLines={1}>
                      {selectedPlaylist.title}
                    </Text>
                    <Text style={styles.modalSubtitle} numberOfLines={2}>
                      {selectedPlaylist.description || "Playlist da GameNight"}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => setSelectedPlaylist(null)}
                    hitSlop={10}
                    style={styles.modalCloseButton}
                  >
                    <Ionicons
                      name="close"
                      size={20}
                      color={colors.textSecondary}
                    />
                  </Pressable>
                </View>

                {canAccessDjPanel ? (
                  <View style={styles.detailStaffActions}>
                    <Pressable
                      onPress={() =>
                        handleEnqueueWholePlaylist(selectedPlaylist)
                      }
                      disabled={enqueuingPlaylist}
                      style={({ pressed }) => [
                        styles.enqueueAllBtn,
                        pressed && styles.pressed,
                        enqueuingPlaylist && styles.disabled,
                      ]}
                    >
                      {enqueuingPlaylist ? (
                        <ActivityIndicator
                          color={colors.textPrimary}
                          size="small"
                        />
                      ) : (
                        <>
                          <Ionicons
                            name="play-outline"
                            size={15}
                            color={colors.textPrimary}
                          />
                          <Text style={styles.enqueueAllText}>
                            Enviar à Fila
                          </Text>
                        </>
                      )}
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        setLinkSearch("");
                        setLinkModalVisible(true);
                      }}
                      style={({ pressed }) => [
                        styles.detailIconBtn,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name="add"
                        size={17}
                        color={colors.primary}
                      />
                    </Pressable>

                    <Pressable
                      onPress={() => openEditModal(selectedPlaylist)}
                      style={({ pressed }) => [
                        styles.detailIconBtn,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name="create-outline"
                        size={16}
                        color={colors.textSecondary}
                      />
                    </Pressable>

                    <Pressable
                      onPress={() => setDeleteTarget(selectedPlaylist)}
                      style={({ pressed }) => [
                        styles.detailIconBtn,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={16}
                        color="#EF4444"
                      />
                    </Pressable>
                  </View>
                ) : null}

                <Text style={styles.sectionLabel}>
                  FAIXAS ({sortedTracks(selectedPlaylist).length})
                </Text>

                <ScrollView
                  style={styles.tracksScroll}
                  showsVerticalScrollIndicator={false}
                >
                  {sortedTracks(selectedPlaylist).length === 0 ? (
                    <Text style={styles.emptyTracksText}>
                      Nenhuma faixa vinculada ainda.
                    </Text>
                  ) : (
                    sortedTracks(selectedPlaylist).map((entry, index) => {
                      const audio = entry.audio;
                      const thumb = getAudioThumbnail(audio);
                      return (
                        <View
                          key={`${entry.id || audio.id}-${index}`}
                          style={styles.trackRow}
                        >
                          {thumb ? (
                            <Image
                              source={{ uri: thumb }}
                              style={styles.trackThumb}
                              resizeMode="cover"
                            />
                          ) : (
                            <View style={styles.trackThumbPlaceholder}>
                              <Text style={styles.trackIndex}>
                                {entry.position || index + 1}
                              </Text>
                            </View>
                          )}

                          <View style={styles.flex}>
                            <Text style={styles.trackTitle} numberOfLines={1}>
                              {audio.title}
                            </Text>
                            <Text style={styles.trackArtist} numberOfLines={1}>
                              {audio.creator} ·{" "}
                              {formatDuration(audio.duration_seconds)}
                            </Text>
                          </View>

                          {canAccessDjPanel ? (
                            <Pressable
                              onPress={() =>
                                handleUnlinkAudio(selectedPlaylist.id, audio.id)
                              }
                              style={({ pressed }) => [
                                styles.miniBtn,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Ionicons
                                name="remove-circle-outline"
                                size={16}
                                color="#EF4444"
                              />
                            </Pressable>
                          ) : (
                            <Pressable
                              onPress={() => handleRequestTrack(audio)}
                              style={({ pressed }) => [
                                styles.requestChip,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Text style={styles.requestChipText}>+ Pedir</Text>
                            </Pressable>
                          )}
                        </View>
                      );
                    })
                  )}
                </ScrollView>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Modal Criar / Editar Playlist */}
      <Modal
        visible={formModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setFormModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingPlaylist ? "Editar Playlist" : "Nova Playlist"}
              </Text>
              <Pressable
                onPress={() => setFormModalVisible(false)}
                hitSlop={10}
                style={styles.modalCloseButton}
              >
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <Text style={styles.fieldLabel}>TÍTULO</Text>
            <TextInput
              value={formTitle}
              onChangeText={setFormTitle}
              placeholder="ex: Clássicos da GameNight"
              placeholderTextColor="#52525B"
              style={styles.modalInput}
            />

            <Text style={styles.fieldLabel}>DESCRIÇÃO</Text>
            <TextInput
              value={formDescription}
              onChangeText={setFormDescription}
              placeholder="Trilha sonora para os campeonatos..."
              placeholderTextColor="#52525B"
              multiline
              style={[styles.modalInput, styles.textArea]}
            />

            <Text style={styles.fieldLabel}>URL DA CAPA (OPCIONAL)</Text>
            <TextInput
              value={formPhoto}
              onChangeText={setFormPhoto}
              placeholder="https://..."
              placeholderTextColor="#52525B"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              style={styles.modalInput}
            />

            {formError ? (
              <Text style={styles.formErrorText}>{formError}</Text>
            ) : null}

            <Pressable
              onPress={handleSavePlaylist}
              disabled={savingForm}
              style={({ pressed }) => [
                styles.primaryButton,
                pressed && styles.pressed,
                savingForm && styles.disabled,
              ]}
            >
              {savingForm ? (
                <ActivityIndicator color={colors.textPrimary} />
              ) : (
                <Text style={styles.primaryButtonText}>
                  {editingPlaylist ? "Salvar Alterações" : "Criar Playlist"}
                </Text>
              )}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal Vincular Áudio à Playlist */}
      <Modal
        visible={linkModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLinkModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, styles.modalTallCard]}>
            <View style={styles.modalHeader}>
              <View style={styles.flex}>
                <Text style={styles.modalTitle}>Adicionar Faixa</Text>
                <Text style={styles.modalSubtitle} numberOfLines={1}>
                  {selectedPlaylist?.title}
                </Text>
              </View>
              <Pressable
                onPress={() => setLinkModalVisible(false)}
                hitSlop={10}
                style={styles.modalCloseButton}
              >
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <TextInput
              value={linkSearch}
              onChangeText={setLinkSearch}
              placeholder="Buscar áudio aprovado..."
              placeholderTextColor="#52525B"
              style={styles.modalInput}
            />

            <ScrollView
              style={styles.tracksScroll}
              showsVerticalScrollIndicator={false}
            >
              {availableAudiosForLink.length === 0 ? (
                <Text style={styles.emptyTracksText}>
                  Nenhum áudio aprovado disponível.
                </Text>
              ) : (
                availableAudiosForLink.map((audio) => (
                  <Pressable
                    key={audio.id}
                    onPress={() => handleLinkAudio(audio)}
                    disabled={linkingAudioId === audio.id}
                    style={({ pressed }) => [
                      styles.trackRow,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.flex}>
                      <Text style={styles.trackTitle} numberOfLines={1}>
                        {audio.title}
                      </Text>
                      <Text style={styles.trackArtist} numberOfLines={1}>
                        {audio.creator} · {formatDuration(audio.duration_seconds)}
                      </Text>
                    </View>
                    {linkingAudioId === audio.id ? (
                      <ActivityIndicator color={colors.primary} size="small" />
                    ) : (
                      <View style={styles.requestChip}>
                        <Text style={styles.requestChipText}>+ Vincular</Text>
                      </View>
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
            <Text style={styles.modalTitle}>Excluir Playlist</Text>
            <Text style={styles.deleteBody}>
              Tem certeza que deseja excluir “{deleteTarget?.title}”? Os áudios
              continuarão salvos no acervo.
            </Text>
            <View style={styles.deleteActions}>
              <Pressable
                onPress={() => setDeleteTarget(null)}
                style={styles.cancelBtn}
              >
                <Text style={styles.cancelBtnText}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={handleDeletePlaylist}
                disabled={deleting}
                style={[styles.dangerBtn, deleting && styles.disabled]}
              >
                {deleting ? (
                  <ActivityIndicator color={colors.textPrimary} />
                ) : (
                  <Text style={styles.primaryButtonText}>Excluir</Text>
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
    backgroundColor: colors.primary,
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
  createButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  createButtonText: {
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
    marginBottom: 16,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 14,
    height: "100%",
  },
  feedbackBanner: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 16,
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
  playlistCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#1E1E22",
    borderRadius: 16,
    padding: 14,
  },
  playlistCover: {
    width: 60,
    height: 60,
    borderRadius: 12,
    backgroundColor: "#1A1625",
  },
  playlistCoverPlaceholder: {
    width: 60,
    height: 60,
    borderRadius: 12,
    backgroundColor: "#1A1625",
    borderWidth: 1,
    borderColor: "#2C2440",
    alignItems: "center",
    justifyContent: "center",
  },
  playlistInfo: {
    flex: 1,
    gap: 3,
  },
  playlistTitle: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: "800",
  },
  playlistDesc: {
    color: "#71717A",
    fontSize: 12,
    lineHeight: 17,
  },
  playlistMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 2,
  },
  playlistMetaText: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: "700",
  },
  emptyCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#1E1E22",
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    gap: 10,
  },
  emptyIconBox: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: "#1A1625",
    borderWidth: 1,
    borderColor: "#2C2440",
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: "800",
  },
  emptySubtitle: {
    color: "#71717A",
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
  },
  emptyActionBtn: {
    marginTop: 6,
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  emptyActionText: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: "700",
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
  modalTallCard: {
    maxHeight: "82%",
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
  detailStaffActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 14,
  },
  enqueueAllBtn: {
    flex: 1,
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.primary,
    borderRadius: 10,
  },
  enqueueAllText: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: "700",
  },
  detailIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionLabel: {
    color: "#71717A",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    marginBottom: 8,
  },
  tracksScroll: {
    maxHeight: 320,
  },
  emptyTracksText: {
    color: "#71717A",
    fontSize: 13,
    textAlign: "center",
    paddingVertical: 18,
  },
  trackRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: "#1E1E22",
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
  },
  trackThumb: {
    width: 38,
    height: 38,
    borderRadius: 8,
  },
  trackThumbPlaceholder: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: "#1A1625",
    alignItems: "center",
    justifyContent: "center",
  },
  trackIndex: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "800",
  },
  trackTitle: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: "700",
  },
  trackArtist: {
    color: "#71717A",
    fontSize: 11,
  },
  miniBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#1C1C21",
    alignItems: "center",
    justifyContent: "center",
  },
  requestChip: {
    backgroundColor: colors.primary,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  requestChipText: {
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
  textArea: {
    height: 80,
    paddingTop: 10,
    textAlignVertical: "top",
  },
  formErrorText: {
    color: "#EF4444",
    fontSize: 13,
    marginTop: 6,
    marginBottom: 8,
  },
  primaryButton: {
    height: 48,
    backgroundColor: colors.primary,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
  },
  primaryButtonText: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: "700",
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

export default PlaylistsScreen;
