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
import { useIsFocused } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Badge, LoadingState } from "../components";
import useAuth from "../hooks/useAuth";
import api from "../services/api";
import userService from "../services/userService";
import colors from "../theme/colors";
import { getInitials, getRoleLabel } from "../utils/formatters";

const ROLE_OPTIONS = [
  { key: "common", label: "Ouvinte", variant: "neutral" },
  { key: "validator", label: "Validador", variant: "accent" },
  { key: "admin", label: "Admin", variant: "primary" },
];

export function ProfileScreen({ navigation }) {
  const {
    user,
    isAuthenticated,
    isAdmin,
    apiUrl,
    refreshProfile,
    updateProfile,
    updateApiUrl,
    restoreDefaultApiUrl,
    logout,
  } = useAuth();
  const isFocused = useIsFocused();

  const [myRequestsCount, setMyRequestsCount] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Editar perfil próprio (PATCH /users/:id)
  const [editLogin, setEditLogin] = useState(user?.login || "");
  const [editEmail, setEditEmail] = useState(user?.email || "");
  const [editPassword, setEditPassword] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Servidor da API
  const [serverUrlInput, setServerUrlInput] = useState(apiUrl);
  const [testingApi, setTestingApi] = useState(false);

  // Gestão de usuários (Admin)
  const [usersList, setUsersList] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [selectedUser, setSelectedUser] = useState(null);
  const [selectedUserRole, setSelectedUserRole] = useState("common");
  const [updatingUser, setUpdatingUser] = useState(false);
  const [deleteTargetUser, setDeleteTargetUser] = useState(null);
  const [deletingUser, setDeletingUser] = useState(false);

  useEffect(() => {
    setEditLogin(user?.login || "");
    setEditEmail(user?.email || "");
  }, [user?.login, user?.email]);

  useEffect(() => {
    setServerUrlInput(apiUrl);
  }, [apiUrl]);

  const loadAccountData = useCallback(async () => {
    if (!isAuthenticated || !user?.id) return;
    try {
      const [audios] = await Promise.all([
        userService.getUserAudios(user.id),
        refreshProfile().catch(() => null),
      ]);
      setMyRequestsCount(audios.length);

      if (isAdmin) {
        setLoadingUsers(true);
        const allUsers = await userService.getUsers();
        setUsersList(allUsers);
      }
    } catch {
      // Mantém dados atuais caso ocorra falha pontual
    } finally {
      setLoadingUsers(false);
      setRefreshing(false);
    }
  }, [isAuthenticated, user?.id, isAdmin, refreshProfile]);

  useEffect(() => {
    if (isFocused && isAuthenticated) {
      loadAccountData();
    }
  }, [isFocused, isAuthenticated, apiUrl, loadAccountData]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return usersList;
    return usersList.filter(
      (item) =>
        (item.login || "").toLowerCase().includes(q) ||
        (item.email || "").toLowerCase().includes(q) ||
        (item.type || "").toLowerCase().includes(q)
    );
  }, [usersList, userSearch]);

  const handleSaveProfile = async () => {
    setFeedback(null);
    const payload = {};
    if (editLogin.trim() && editLogin.trim() !== user?.login) {
      payload.login = editLogin.trim();
    }
    if (editEmail.trim() && editEmail.trim() !== user?.email) {
      if (!editEmail.includes("@")) {
        setFeedback({ type: "error", text: "Informe um e-mail válido." });
        return;
      }
      payload.email = editEmail.trim();
    }
    if (editPassword.length > 0) {
      if (editPassword.length < 8) {
        setFeedback({
          type: "error",
          text: "A nova senha deve ter no mínimo 8 caracteres.",
        });
        return;
      }
      payload.password = editPassword;
    }

    if (Object.keys(payload).length === 0) {
      setFeedback({ type: "error", text: "Nenhuma alteração para salvar." });
      return;
    }

    setSavingProfile(true);
    try {
      await updateProfile(payload);
      setEditPassword("");
      setFeedback({
        type: "success",
        text: "Perfil atualizado com sucesso!",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err?.message || "Não foi possível atualizar o perfil.",
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveServerUrl = async () => {
    setFeedback(null);
    setTestingApi(true);
    try {
      updateApiUrl(serverUrlInput);
      await api.checkHealth();
      setFeedback({
        type: "success",
        text: "Conexão com o servidor validada!",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err?.message || "Não foi possível conectar ao servidor.",
      });
    } finally {
      setTestingApi(false);
    }
  };

  const handleUpdateUserRole = async () => {
    if (!selectedUser) return;
    setUpdatingUser(true);
    setFeedback(null);
    try {
      await userService.patchUser(selectedUser.id, { type: selectedUserRole });
      setFeedback({
        type: "success",
        text: `Permissão de @${selectedUser.login} atualizada para ${getRoleLabel(selectedUserRole)}.`,
      });
      setSelectedUser(null);
      loadAccountData();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err?.message || "Não foi possível atualizar a permissão.",
      });
    } finally {
      setUpdatingUser(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTargetUser) return;
    setDeletingUser(true);
    setFeedback(null);
    try {
      await userService.deleteUser(deleteTargetUser.id);
      setFeedback({
        type: "success",
        text: `Usuário @${deleteTargetUser.login} removido.`,
      });
      setDeleteTargetUser(null);
      loadAccountData();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err?.message || "Não foi possível excluir o usuário.",
      });
    } finally {
      setDeletingUser(false);
    }
  };

  const handleLogout = () => {
    logout();
  };

  const roleVariant =
    user?.type === "admin"
      ? "primary"
      : user?.type === "validator"
        ? "accent"
        : "neutral";

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadAccountData();
              }}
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
                <Text style={styles.headerTag}>CONTA</Text>
              </View>
              <Text style={styles.headerSubtitle}>
                Perfil, conexão e permissões
              </Text>
            </View>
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

          {/* Cartão de Identidade */}
          <View style={styles.profileCard}>
            <View style={styles.avatarLarge}>
              <Text style={styles.avatarLargeText}>
                {getInitials(user?.login)}
              </Text>
            </View>
            <View style={styles.flex}>
              <Text style={styles.profileName}>@{user?.login}</Text>
              <Text style={styles.profileEmail} numberOfLines={1}>
                {user?.email}
              </Text>
              <View style={styles.profileBadgesRow}>
                <Badge label={getRoleLabel(user?.type)} variant={roleVariant} />
                <Text style={styles.requestsCountText}>
                  {myRequestsCount}{" "}
                  {myRequestsCount === 1 ? "pedido" : "pedidos"}
                </Text>
              </View>
            </View>
          </View>

          {/* Editar Dados da Conta */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>MEUS DADOS</Text>
            <View style={styles.card}>
              <Text style={styles.fieldLabel}>USUÁRIO</Text>
              <TextInput
                value={editLogin}
                onChangeText={setEditLogin}
                autoCapitalize="none"
                style={styles.input}
              />

              <Text style={styles.fieldLabel}>E-MAIL</Text>
              <TextInput
                value={editEmail}
                onChangeText={setEditEmail}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                style={styles.input}
              />

              <Text style={styles.fieldLabel}>NOVA SENHA (OPCIONAL)</Text>
              <TextInput
                value={editPassword}
                onChangeText={setEditPassword}
                placeholder="Deixe em branco para manter"
                placeholderTextColor="#52525B"
                secureTextEntry
                style={styles.input}
              />

              <Pressable
                onPress={handleSaveProfile}
                disabled={savingProfile}
                style={({ pressed }) => [
                  styles.primaryButton,
                  pressed && styles.pressed,
                  savingProfile && styles.disabled,
                ]}
              >
                {savingProfile ? (
                  <ActivityIndicator color={colors.textPrimary} />
                ) : (
                  <Text style={styles.primaryButtonText}>Salvar Perfil</Text>
                )}
              </Pressable>
            </View>
          </View>

          <View style={styles.sectionDivider} />

          {/* Gestão de Usuários (Somente Admin) */}
          {isAdmin ? (
            <>
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>GESTÃO DE USUÁRIOS</Text>
                  <Text style={styles.sectionMeta}>
                    {usersList.length} contas
                  </Text>
                </View>

                <View style={styles.searchWrapper}>
                  <Ionicons name="search" size={18} color="#52525B" />
                  <TextInput
                    value={userSearch}
                    onChangeText={setUserSearch}
                    placeholder="Buscar usuário ou e-mail..."
                    placeholderTextColor="#52525B"
                    style={styles.searchInput}
                  />
                </View>

                {loadingUsers ? (
                  <LoadingState compact message="Carregando usuários..." />
                ) : (
                  <View style={styles.usersCard}>
                    {filteredUsers.map((item, idx) => {
                      const isSelf = item.id === user?.id;
                      const variant =
                        item.type === "admin"
                          ? "primary"
                          : item.type === "validator"
                            ? "accent"
                            : "neutral";
                      return (
                        <View
                          key={item.id}
                          style={[
                            styles.userRow,
                            idx < filteredUsers.length - 1 &&
                              styles.userRowDivider,
                          ]}
                        >
                          <View style={styles.userAvatar}>
                            <Text style={styles.userAvatarText}>
                              {getInitials(item.login)}
                            </Text>
                          </View>

                          <View style={styles.flex}>
                            <View style={styles.userTitleLine}>
                              <Text style={styles.userLogin} numberOfLines={1}>
                                @{item.login}
                                {isSelf ? " (você)" : ""}
                              </Text>
                            </View>
                            <Text style={styles.userEmail} numberOfLines={1}>
                              {item.email}
                            </Text>
                          </View>

                          <Badge
                            label={item.type}
                            variant={variant}
                            style={styles.compactBadge}
                          />

                          <Pressable
                            onPress={() => {
                              setSelectedUser(item);
                              setSelectedUserRole(item.type || "common");
                            }}
                            style={styles.miniIconBtn}
                          >
                            <Ionicons
                              name="shield-outline"
                              size={15}
                              color={colors.primary}
                            />
                          </Pressable>

                          {!isSelf ? (
                            <Pressable
                              onPress={() => setDeleteTargetUser(item)}
                              style={styles.miniIconBtn}
                            >
                              <Ionicons
                                name="trash-outline"
                                size={15}
                                color="#EF4444"
                              />
                            </Pressable>
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>

              <View style={styles.sectionDivider} />
            </>
          ) : null}

          {/* Configuração da API */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>SERVIDOR DA RÁDIO (API)</Text>
            <View style={styles.card}>
              <Text style={styles.fieldLabel}>ENDEREÇO DO BACKEND</Text>
              <TextInput
                value={serverUrlInput}
                onChangeText={setServerUrlInput}
                placeholder="http://192.168.0.10:3000"
                placeholderTextColor="#52525B"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                style={styles.input}
              />
              <View style={styles.serverButtonsRow}>
                <Pressable
                  onPress={() => {
                    const restored = restoreDefaultApiUrl();
                    setServerUrlInput(restored);
                    setFeedback({
                      type: "success",
                      text: `Endereço padrão restaurado (${restored}).`,
                    });
                  }}
                  style={styles.secondaryBtn}
                >
                  <Text style={styles.secondaryBtnText}>Padrão</Text>
                </Pressable>
                <Pressable
                  onPress={handleSaveServerUrl}
                  disabled={testingApi}
                  style={[
                    styles.primaryButton,
                    styles.flex,
                    styles.noMarginTop,
                    testingApi && styles.disabled,
                  ]}
                >
                  {testingApi ? (
                    <ActivityIndicator color={colors.textPrimary} />
                  ) : (
                    <Text style={styles.primaryButtonText}>Testar / Salvar</Text>
                  )}
                </Pressable>
              </View>
            </View>
          </View>

          <Pressable
            onPress={handleLogout}
            style={({ pressed }) => [
              styles.logoutButton,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="log-out-outline" size={18} color="#EF4444" />
            <Text style={styles.logoutButtonText}>Sair da Conta</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Modal Alterar Permissão do Usuário */}
      <Modal
        visible={Boolean(selectedUser)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedUser(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.flex}>
                <Text style={styles.modalTitle}>Alterar Permissão</Text>
                <Text style={styles.modalSubtitle}>
                  @{selectedUser?.login} · {selectedUser?.email}
                </Text>
              </View>
              <Pressable
                onPress={() => setSelectedUser(null)}
                style={styles.modalCloseButton}
              >
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <View style={styles.rolesStack}>
              {ROLE_OPTIONS.map((role) => {
                const active = selectedUserRole === role.key;
                return (
                  <Pressable
                    key={role.key}
                    onPress={() => setSelectedUserRole(role.key)}
                    style={[
                      styles.roleOptionRow,
                      active && styles.roleOptionRowActive,
                    ]}
                  >
                    <Ionicons
                      name={active ? "radio-button-on" : "radio-button-off"}
                      size={18}
                      color={active ? colors.primary : "#52525B"}
                    />
                    <Text style={styles.roleOptionLabel}>{role.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              onPress={handleUpdateUserRole}
              disabled={updatingUser}
              style={[styles.primaryButton, updatingUser && styles.disabled]}
            >
              {updatingUser ? (
                <ActivityIndicator color={colors.textPrimary} />
              ) : (
                <Text style={styles.primaryButtonText}>Salvar Permissão</Text>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Modal Excluir Usuário */}
      <Modal
        visible={Boolean(deleteTargetUser)}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteTargetUser(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Excluir Usuário</Text>
            <Text style={styles.deleteBody}>
              Tem certeza que deseja remover a conta @{deleteTargetUser?.login}?
            </Text>
            <View style={styles.deleteActions}>
              <Pressable
                onPress={() => setDeleteTargetUser(null)}
                style={styles.cancelBtn}
              >
                <Text style={styles.cancelBtnText}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={handleDeleteUser}
                disabled={deletingUser}
                style={[styles.dangerBtn, deletingUser && styles.disabled]}
              >
                {deletingUser ? (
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
    paddingBottom: 36,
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
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#1E1E22",
    borderRadius: 16,
    padding: 16,
    marginBottom: 22,
  },
  avatarLarge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#231C34",
    borderWidth: 1,
    borderColor: "#362B52",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarLargeText: {
    color: "#C4B5FD",
    fontSize: 18,
    fontWeight: "900",
  },
  profileName: {
    color: colors.textPrimary,
    fontSize: 17,
    fontWeight: "800",
  },
  profileEmail: {
    color: colors.textSecondary,
    fontSize: 13,
    marginTop: 2,
  },
  profileBadgesRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 8,
  },
  requestsCountText: {
    color: "#71717A",
    fontSize: 12,
    fontWeight: "600",
  },
  section: {
    gap: 10,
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
  },
  sectionDivider: {
    height: 1,
    backgroundColor: "#18181B",
    marginVertical: 22,
  },
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#1E1E22",
    borderRadius: 16,
    padding: 16,
  },
  fieldLabel: {
    color: "#71717A",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    marginBottom: 6,
    marginTop: 8,
  },
  input: {
    height: 46,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    color: colors.textPrimary,
    fontSize: 14,
    marginBottom: 4,
  },
  primaryButton: {
    height: 46,
    backgroundColor: colors.primary,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
  },
  noMarginTop: {
    marginTop: 0,
  },
  primaryButtonText: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
  serverButtonsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
  },
  secondaryBtn: {
    height: 46,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: "700",
  },
  searchWrapper: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 14,
    height: "100%",
  },
  usersCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#1E1E22",
    borderRadius: 16,
    overflow: "hidden",
  },
  userRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  userRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: "#1E1E22",
  },
  userAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#231C34",
    alignItems: "center",
    justifyContent: "center",
  },
  userAvatarText: {
    color: "#C4B5FD",
    fontSize: 11,
    fontWeight: "800",
  },
  userTitleLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  userLogin: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: "700",
  },
  userEmail: {
    color: "#71717A",
    fontSize: 11,
  },
  compactBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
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
  logoutButton: {
    marginTop: 26,
    height: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "rgba(220, 38, 38, 0.1)",
    borderWidth: 1,
    borderColor: "rgba(220, 38, 38, 0.35)",
    borderRadius: 14,
  },
  logoutButtonText: {
    color: "#EF4444",
    fontSize: 14,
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
    fontSize: 12,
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
  rolesStack: {
    gap: 8,
    marginBottom: 6,
  },
  roleOptionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 13,
  },
  roleOptionRowActive: {
    borderColor: colors.primary,
    backgroundColor: "#1F1A2E",
  },
  roleOptionLabel: {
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

export default ProfileScreen;
