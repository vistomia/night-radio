import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import useAuth from "../hooks/useAuth";
import api from "../services/api";
import queueService from "../services/queueService";
import colors from "../theme/colors";

export function LoginScreen({ navigation }) {
  const {
    loading,
    login,
    register,
    clearError,
    apiUrl,
    updateApiUrl,
    restoreDefaultApiUrl,
  } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginFeedback, setLoginFeedback] = useState(null);
  const [radioState, setRadioState] = useState("idle");

  // Modal de Cadastro (POST /users + POST /users/login)
  const [registerModalVisible, setRegisterModalVisible] = useState(false);
  const [regLogin, setRegLogin] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [registerFeedback, setRegisterFeedback] = useState(null);

  // Modal "Esqueceu a senha?"
  const [forgotModalVisible, setForgotModalVisible] = useState(false);

  // Modal de Configuração do Servidor da API
  const [serverModalVisible, setServerModalVisible] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState(apiUrl);
  const [serverFeedback, setServerFeedback] = useState(null);
  const [testingServer, setTestingServer] = useState(false);

  useEffect(() => {
    let active = true;
    queueService
      .getPlayerStatus()
      .then((status) => {
        if (!active) return;
        if (status?.announcing) {
          setRadioState("announcing");
        } else {
          setRadioState(status?.state || "idle");
        }
      })
      .catch(() => {
        if (active) setRadioState("offline");
      });
    return () => {
      active = false;
    };
  }, [apiUrl]);

  const handleLogin = async () => {
    setLoginFeedback(null);
    clearError();

    const trimmedEmail = email.trim();

    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setLoginFeedback("Informe um e-mail válido para entrar.");
      return;
    }

    if (!password) {
      setLoginFeedback("Informe sua senha.");
      return;
    }

    try {
      await login({
        email: trimmedEmail,
        password,
      });

      setPassword("");
    } catch (err) {
      setLoginFeedback(err?.message || "Não foi possível entrar.");
    }
  };

  const handleGuestListen = () => {
    setLoginFeedback(null);
    clearError();
    navigation.navigate("OUVINTE");
  };

  const openRegisterModal = () => {
    setRegisterFeedback(null);
    clearError();
    setRegisterModalVisible(true);
  };

  const closeRegisterModal = () => {
    setRegisterModalVisible(false);
    setRegisterFeedback(null);
  };

  const handleRegister = async () => {
    setRegisterFeedback(null);
    clearError();

    if (
      !regLogin.trim() ||
      !regEmail.trim() ||
      !regEmail.includes("@") ||
      regPassword.length < 8
    ) {
      setRegisterFeedback({
        type: "error",
        text: "Preencha usuário, e-mail válido e senha com no mínimo 8 caracteres.",
      });
      return;
    }

    try {
      await register({
        login: regLogin,
        email: regEmail,
        password: regPassword,
      });
      setRegLogin("");
      setRegEmail("");
      setRegPassword("");
      setRegisterModalVisible(false);
    } catch (err) {
      setRegisterFeedback({
        type: "error",
        text: err?.message || "Não foi possível concluir o cadastro.",
      });
    }
  };

  const openServerModal = () => {
    setServerUrlInput(apiUrl);
    setServerFeedback(null);
    setServerModalVisible(true);
  };

  const handleSaveServerUrl = async () => {
    setServerFeedback(null);
    setTestingServer(true);
    try {
      updateApiUrl(serverUrlInput);
      await api.checkHealth();
      setServerFeedback({
        type: "success",
        text: "Servidor conectado com sucesso!",
      });
      setRadioState("idle");
    } catch (err) {
      setServerFeedback({
        type: "error",
        text: err?.message || "Não foi possível conectar ao servidor informado.",
      });
    } finally {
      setTestingServer(false);
    }
  };

  const handleResetServerUrl = () => {
    const defaultUrl = restoreDefaultApiUrl();
    setServerUrlInput(defaultUrl);
    setServerFeedback({
      type: "success",
      text: `URL padrão restaurada (${defaultUrl}).`,
    });
  };

  const livePillLabel =
    radioState === "announcing"
      ? "AVISO AO VIVO"
      : radioState === "playing"
        ? "NO AR AGORA"
        : radioState === "paused"
          ? "TRANSMISSÃO PAUSADA"
          : radioState === "offline"
            ? "SERVIDOR OFFLINE"
            : "RÁDIO CONECTADA";

  const liveDotColor =
    radioState === "playing" || radioState === "announcing"
      ? colors.danger
      : radioState === "offline"
        ? "#52525B"
        : colors.success;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.topUtilityRow}>
          <Pressable
            onPress={openServerModal}
            style={({ pressed }) => [
              styles.serverChip,
              pressed && styles.pressed,
            ]}
            hitSlop={8}
          >
            <Ionicons
              name="server-outline"
              size={14}
              color={colors.textSecondary}
            />
            <Text style={styles.serverChipText} numberOfLines={1}>
              API
            </Text>
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Topo centralizado */}
          <View style={styles.brandSection}>
            <View style={styles.iconBox}>
              <View style={styles.discOuterRing}>
                <View style={styles.discInnerRing}>
                  <Ionicons
                    name="play"
                    size={16}
                    color={colors.accent}
                    style={styles.playIconOffset}
                  />
                </View>
              </View>
            </View>

            <View style={styles.logoTextContainer}>
              <Text style={styles.brandWordmark}>
                <Text style={styles.brandGame}>GAME</Text>
                <Text style={styles.brandNight}>NIGHT</Text>
              </Text>
              <Text style={styles.brandRadio}>RADIO</Text>
            </View>

            <View style={styles.livePill}>
              <View style={[styles.liveDot, { backgroundColor: liveDotColor }]} />
              <Text style={styles.livePillText}>{livePillLabel}</Text>
            </View>
          </View>

          {/* Formulário limpo diretamente sobre #09090B */}
          <View style={styles.formSection}>
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>E-MAIL</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="seu@email.com"
                placeholderTextColor="#52525B"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                style={styles.input}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>SENHA</Text>
              <View style={styles.passwordInputWrapper}>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="••••••••"
                  placeholderTextColor="#52525B"
                  secureTextEntry={!showPassword}
                  style={styles.passwordInput}
                  onSubmitEditing={handleLogin}
                />
                <Pressable
                  onPress={() => setShowPassword((prev) => !prev)}
                  hitSlop={10}
                  style={styles.eyeButton}
                >
                  <Ionicons
                    name={showPassword ? "eye-off-outline" : "eye-outline"}
                    size={20}
                    color={colors.textSecondary}
                  />
                </Pressable>
              </View>
            </View>

            <Pressable
              onPress={() => setForgotModalVisible(true)}
              style={styles.forgotLinkWrapper}
              hitSlop={8}
            >
              <Text style={styles.forgotLink}>Esqueceu a senha?</Text>
            </Pressable>

            {loginFeedback ? (
              <Text style={styles.errorText}>{loginFeedback}</Text>
            ) : null}

            <Pressable
              onPress={handleLogin}
              disabled={loading}
              style={({ pressed }) => [
                styles.primaryButton,
                pressed && styles.pressed,
                loading && styles.disabled,
              ]}
            >
              {loading ? (
                <ActivityIndicator color={colors.textPrimary} />
              ) : (
                <Text style={styles.primaryButtonText}>Entrar</Text>
              )}
            </Pressable>

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>ou</Text>
              <View style={styles.dividerLine} />
            </View>

            <Pressable
              onPress={handleGuestListen}
              style={({ pressed }) => [
                styles.staffButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.staffButtonText}>Ouvir sem entrar</Text>
            </Pressable>

            <View style={styles.footerRow}>
              <Text style={styles.footerText}>Não tem conta? </Text>
              <Pressable onPress={openRegisterModal} hitSlop={8}>
                <Text style={styles.footerLink}>Cadastre-se</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Modal escuro de Cadastro conectado ao POST /users + POST /users/login */}
      <Modal
        visible={registerModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeRegisterModal}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.flex}>
                <Text style={styles.modalTitle}>Criar Conta</Text>
                <Text style={styles.modalSubtitle}>
                  Cadastre-se para pedir músicas na GameNight
                </Text>
              </View>
              <Pressable
                onPress={closeRegisterModal}
                hitSlop={10}
                style={styles.modalCloseButton}
              >
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>USUÁRIO</Text>
              <TextInput
                value={regLogin}
                onChangeText={setRegLogin}
                placeholder="ex: gamer_liz"
                placeholderTextColor="#52525B"
                autoCapitalize="none"
                style={styles.modalInput}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>E-MAIL</Text>
              <TextInput
                value={regEmail}
                onChangeText={setRegEmail}
                placeholder="seu@email.com"
                placeholderTextColor="#52525B"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                style={styles.modalInput}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>SENHA</Text>
              <View style={styles.modalPasswordWrapper}>
                <TextInput
                  value={regPassword}
                  onChangeText={setRegPassword}
                  placeholder="Mínimo 8 caracteres"
                  placeholderTextColor="#52525B"
                  secureTextEntry={!showRegPassword}
                  style={styles.passwordInput}
                />
                <Pressable
                  onPress={() => setShowRegPassword((prev) => !prev)}
                  hitSlop={10}
                  style={styles.eyeButton}
                >
                  <Ionicons
                    name={showRegPassword ? "eye-off-outline" : "eye-outline"}
                    size={20}
                    color={colors.textSecondary}
                  />
                </Pressable>
              </View>
            </View>

            {registerFeedback ? (
              <Text style={styles.errorText}>{registerFeedback.text}</Text>
            ) : null}

            <Pressable
              onPress={handleRegister}
              disabled={loading}
              style={({ pressed }) => [
                styles.primaryButton,
                styles.modalSubmitButton,
                pressed && styles.pressed,
                loading && styles.disabled,
              ]}
            >
              {loading ? (
                <ActivityIndicator color={colors.textPrimary} />
              ) : (
                <Text style={styles.primaryButtonText}>Criar conta</Text>
              )}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal discreto "Esqueceu a senha?" */}
      <Modal
        visible={forgotModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setForgotModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Recuperar acesso</Text>
              <Pressable
                onPress={() => setForgotModalVisible(false)}
                hitSlop={10}
                style={styles.modalCloseButton}
              >
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            <Text style={styles.modalBodyText}>
              Procure a equipe da GameNight Radio na mesa de som ou crie uma nova
              conta para continuar enviando seus pedidos. Contas DJ/Validador são
              liberadas pelo administrador na aba Conta.
            </Text>
            <Pressable
              onPress={() => setForgotModalVisible(false)}
              style={({ pressed }) => [
                styles.primaryButton,
                styles.modalSubmitButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.primaryButtonText}>Entendi</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Modal de Configuração de Endereço da API */}
      <Modal
        visible={serverModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setServerModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.flex}>
                <Text style={styles.modalTitle}>Servidor da API</Text>
                <Text style={styles.modalSubtitle}>
                  Configure o endereço do backend na rede local
                </Text>
              </View>
              <Pressable
                onPress={() => setServerModalVisible(false)}
                hitSlop={10}
                style={styles.modalCloseButton}
              >
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>URL DO BACKEND</Text>
              <TextInput
                value={serverUrlInput}
                onChangeText={setServerUrlInput}
                placeholder="http://192.168.0.10:3000"
                placeholderTextColor="#52525B"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                style={styles.modalInput}
              />
            </View>

            {serverFeedback ? (
              <Text
                style={
                  serverFeedback.type === "success"
                    ? styles.successText
                    : styles.errorText
                }
              >
                {serverFeedback.text}
              </Text>
            ) : null}

            <View style={styles.serverActionsRow}>
              <Pressable
                onPress={handleResetServerUrl}
                style={({ pressed }) => [
                  styles.secondaryModalBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.secondaryModalBtnText}>Padrão</Text>
              </Pressable>
              <Pressable
                onPress={handleSaveServerUrl}
                disabled={testingServer}
                style={({ pressed }) => [
                  styles.primaryButton,
                  styles.flex,
                  pressed && styles.pressed,
                  testingServer && styles.disabled,
                ]}
              >
                {testingServer ? (
                  <ActivityIndicator color={colors.textPrimary} />
                ) : (
                  <Text style={styles.primaryButtonText}>Salvar e Testar</Text>
                )}
              </Pressable>
            </View>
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
  topUtilityRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  serverChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  serverChipText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 26,
    paddingTop: 12,
    paddingBottom: 32,
  },
  brandSection: {
    alignItems: "center",
    marginBottom: 34,
  },
  iconBox: {
    width: 68,
    height: 68,
    borderRadius: 18,
    backgroundColor: "#14121C",
    borderWidth: 1,
    borderColor: "#2C2440",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  discOuterRing: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  discInnerRing: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(139, 111, 201, 0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  playIconOffset: {
    marginLeft: 2,
  },
  logoTextContainer: {
    alignItems: "center",
    marginBottom: 14,
  },
  brandWordmark: {
    fontSize: 28,
    fontWeight: "900",
    letterSpacing: -0.5,
  },
  brandGame: {
    color: colors.textPrimary,
  },
  brandNight: {
    color: colors.accent,
  },
  brandRadio: {
    marginTop: 2,
    color: colors.primary,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 5,
  },
  livePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.danger,
  },
  livePillText: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.2,
  },
  formSection: {
    width: "100%",
  },
  fieldGroup: {
    marginBottom: 16,
  },
  label: {
    color: "#71717A",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    marginBottom: 8,
  },
  input: {
    height: 52,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    color: colors.textPrimary,
    fontSize: 14,
  },
  passwordInputWrapper: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingLeft: 16,
    paddingRight: 12,
  },
  passwordInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 14,
    height: "100%",
  },
  eyeButton: {
    padding: 4,
  },
  forgotLinkWrapper: {
    alignSelf: "flex-end",
    marginTop: -4,
    marginBottom: 22,
  },
  forgotLink: {
    color: "#71717A",
    fontSize: 12,
    fontWeight: "500",
  },
  errorText: {
    color: "#EF4444",
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 14,
  },
  successText: {
    color: "#22C55E",
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 14,
  },
  primaryButton: {
    height: 52,
    backgroundColor: colors.primary,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonText: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: "700",
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginVertical: 18,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: "#1E1E22",
  },
  dividerText: {
    color: "#52525B",
    fontSize: 12,
    fontWeight: "500",
  },
  staffButton: {
    height: 52,
    backgroundColor: "#0D0B12",
    borderWidth: 1,
    borderColor: "rgba(139, 111, 201, 0.42)",
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  staffButtonText: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: "700",
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 26,
  },
  footerText: {
    color: "#71717A",
    fontSize: 13,
  },
  footerLink: {
    color: colors.accent,
    fontSize: 13,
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
  modalBodyText: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 10,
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
  modalPasswordWrapper: {
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingLeft: 14,
    paddingRight: 10,
  },
  modalSubmitButton: {
    marginTop: 6,
  },
  serverActionsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  secondaryModalBtn: {
    height: 52,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryModalBtnText: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: "700",
  },
});

export default LoginScreen;
