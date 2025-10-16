import { createContext, useContext } from "react";
import { StyleSheet, Text as NativeText } from "react-native";

export const light = {
  background: "#f3f5fa", card: "#ffffff", text: "#18233b", muted: "#647087",
  line: "#dce2ec", soft: "#e9edf5", accent: "#833b60", onAccent: "#ffffff", danger: "#d53454",
};
export const dark = {
  background: "#171218", card: "#241c25", text: "#edf1fa", muted: "#aab7ce",
  line: "#4b394a", soft: "#352936", accent: "#eab0cc", onAccent: "#18233b", danger: "#ff97ac",
};

export const fonts = {
  Manrope: require("../assets/manrope-400.ttf"),
  ManropeSemibold: require("../assets/manrope-600.ttf"),
  ManropeBold: require("../assets/manrope-700.ttf"),
  ManropeExtraBold: require("../assets/manrope-800.ttf"),
};

export function Text({ style, ...props }) {
  const weight = StyleSheet.flatten(style)?.fontWeight;
  const fontFamily = weight === "800" || weight === "900" ? "ManropeExtraBold"
    : weight === "700" || weight === "bold" ? "ManropeBold"
    : weight === "600" || weight === "500" ? "ManropeSemibold" : "Manrope";
  return <NativeText {...props} style={[style, { fontFamily, fontWeight: "normal" }]} />;
}

export const ThemeContext = createContext(light);
export const useColors = () => useContext(ThemeContext);
export const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  content: { width: "100%", maxWidth: 620, alignSelf: "center", padding: 16, gap: 14 },
  heading: { fontSize: 27, fontWeight: "800", letterSpacing: -0.8 },
  title: { fontSize: 17, fontWeight: "700" },
  body: { fontSize: 14, lineHeight: 21 },
  small: { fontSize: 12, lineHeight: 18 },
});
