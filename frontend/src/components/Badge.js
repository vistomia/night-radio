import React from "react";
import { StyleSheet, Text, View } from "react-native";
import colors from "../theme/colors";

const VARIANT_STYLES = {
  primary: {
    backgroundColor: "rgba(139, 111, 201, 0.18)",
    borderColor: colors.primary,
    textColor: colors.primary,
  },
  accent: {
    backgroundColor: "rgba(245, 158, 11, 0.18)",
    borderColor: colors.accent,
    textColor: colors.accent,
  },
  success: {
    backgroundColor: "rgba(22, 163, 74, 0.18)",
    borderColor: colors.success,
    textColor: colors.success,
  },
  danger: {
    backgroundColor: "rgba(220, 38, 38, 0.18)",
    borderColor: colors.danger,
    textColor: colors.danger,
  },
  neutral: {
    backgroundColor: "rgba(161, 161, 170, 0.14)",
    borderColor: colors.border,
    textColor: colors.textSecondary,
  },
};

export function Badge({ label, variant = "primary", style, textStyle }) {
  const palette = VARIANT_STYLES[variant] || VARIANT_STYLES.primary;

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: palette.backgroundColor,
          borderColor: palette.borderColor,
        },
        style,
      ]}
    >
      <Text
        style={[styles.text, { color: palette.textColor }, textStyle]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  text: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
});

export default Badge;
