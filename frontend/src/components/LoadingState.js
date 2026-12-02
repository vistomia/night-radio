import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import colors from "../theme/colors";

export function LoadingState({
  message = "Carregando...",
  size = "large",
  compact = false,
  style,
}) {
  return (
    <View style={[styles.container, compact && styles.compact, style]}>
      <ActivityIndicator size={size} color={colors.primary} />
      {message ? <Text style={styles.message}>{message}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 32,
    paddingHorizontal: 16,
    gap: 12,
  },
  compact: {
    paddingVertical: 16,
  },
  message: {
    color: colors.textSecondary,
    fontSize: 14,
    textAlign: "center",
  },
});

export default LoadingState;
