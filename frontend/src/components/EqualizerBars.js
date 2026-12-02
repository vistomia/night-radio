import React from "react";
import { StyleSheet, View } from "react-native";
import colors from "../theme/colors";

export function EqualizerBars({ color = colors.accent, size = 18, style }) {
  const barWidth = Math.max(2.5, Math.round(size * 0.18));
  const gap = Math.max(2, Math.round(size * 0.14));

  return (
    <View style={[styles.container, { height: size, gap }, style]}>
      <View
        style={[
          styles.bar,
          {
            width: barWidth,
            height: Math.round(size * 0.42),
            backgroundColor: color,
          },
        ]}
      />
      <View
        style={[
          styles.bar,
          {
            width: barWidth,
            height: Math.round(size * 0.95),
            backgroundColor: color,
          },
        ]}
      />
      <View
        style={[
          styles.bar,
          {
            width: barWidth,
            height: Math.round(size * 0.62),
            backgroundColor: color,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "center",
  },
  bar: {
    borderRadius: 2,
  },
});

export default EqualizerBars;
