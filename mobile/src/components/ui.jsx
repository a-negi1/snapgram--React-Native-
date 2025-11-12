import Ionicons from "@expo/vector-icons/Ionicons";
import { useEvent } from "expo";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect, useState } from "react";
import { ActivityIndicator, AppState, Image, Pressable, TextInput, View } from "react-native";
import { styles, Text, useColors } from "../theme";

export function Brand({ width = 101 }) {
  return <Image source={require("../../assets/snapgram-wordmark.png")} accessibilityLabel="Snapgram"
    accessible resizeMode="contain" style={{ width, height: width * 0.34 }} />;
}

export function Icon({ name, size = 22, color }) {
  const colors = useColors();
  return <Ionicons name={name} size={size} color={color || colors.text} />;
}

export function IconButton({ name, label, onPress, color, disabled, size, checked, style }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
    accessibilityState={{ disabled: Boolean(disabled), selected: checked }} onPress={onPress}
    style={({ pressed }) => [{ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center",
      opacity: pressed || disabled ? 0.5 : 1 }, style]}>
    <Icon name={name} color={color} size={size} />
  </Pressable>;
}

export function Button({ label, onPress, secondary, disabled, icon }) {
  const c = useColors();
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: Boolean(disabled) }} onPress={onPress} disabled={disabled}
    style={({ pressed }) => [{ minHeight: 46, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, gap: 8,
      flexDirection: "row", justifyContent: "center", alignItems: "center", opacity: pressed || disabled ? 0.56 : 1,
      backgroundColor: secondary ? c.soft : c.accent }]}>
    {icon && <Icon name={icon} size={17} color={secondary ? c.accent : c.onAccent} />}
    <Text style={{ color: secondary ? c.accent : c.onAccent, fontWeight: "700", fontSize: 14, flexShrink: 1 }}>{label}</Text>
  </Pressable>;
}

export function Field({ label, labelAction, multiline, style, ...props }) {
  const c = useColors();
  return <View style={{ gap: 6 }}>
    {label && <View style={styles.between}>
      <Text style={[styles.small, { color: c.text, fontWeight: "700" }]}>{label}</Text>{labelAction}
    </View>}
    <TextInput accessibilityLabel={label || props.placeholder} multiline={multiline}
      placeholderTextColor={c.muted} selectionColor={c.accent}
      style={[{ backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderRadius: 12, color: c.text,
        paddingHorizontal: 13, paddingVertical: 10, minHeight: multiline ? 84 : 46,
        textAlignVertical: multiline ? "top" : "center", fontFamily: "Manrope", fontSize: 16 }, style]} {...props} />
  </View>;
}

export function Avatar({ url, name, size = 42 }) {
  const c = useColors();
  const [failedUrl, setFailedUrl] = useState(null);
  return <View style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden",
    backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}>
    {!!url && failedUrl !== url
      ? <Image source={{ uri: url }} style={{ width: size, height: size }} resizeMode="cover"
          onError={() => setFailedUrl(url)} />
      : <Text style={{ color: c.accent, fontSize: Math.round(size * 0.38), fontWeight: "800" }}>{name?.charAt(0)?.toUpperCase() || "?"}</Text>}
  </View>;
}

export function Status({ loading, error, empty, retry }) {
  const c = useColors();
  if (!loading && !error && !empty) return null;
  return <View style={{ alignItems: "center", alignSelf: "center", padding: 22, gap: 12 }}>
    {loading ? <ActivityIndicator color={c.accent} accessibilityLabel="Loading" /> :
      <Text accessibilityLiveRegion="polite" style={[styles.body, { color: error ? c.danger : c.muted, textAlign: "center" }]}>{error || empty}</Text>}
    {!loading && !!error && retry && <Button label="Try again" onPress={retry} secondary />}
  </View>;
}

export function timeAgo(date) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 1000));
  if (!date || !Number.isFinite(seconds)) return "";
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  return `${Math.floor(seconds / 86400)}d`;
}

export function Video({ uri, active = true, autoPlay = false, loop = false, controls = true, style, fit = "contain", overlayPosition }) {
  const [foreground, setForeground] = useState(AppState.currentState !== "background");
  const player = useVideoPlayer(uri, p => { p.loop = loop; p.muted = autoPlay; });
  const { error } = useEvent(player, "statusChange", { status: player.status });
  useEffect(() => {
    const subscription = AppState.addEventListener("change", state => setForeground(state === "active"));
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (!active || !foreground) player.pause();
    else if (autoPlay) player.play();
  }, [active, autoPlay, foreground, player]);
  return <View style={[{ backgroundColor: "#100d12", overflow: "hidden" }, style]}>
    <VideoView player={player} nativeControls={controls} contentFit={fit} surfaceType="textureView"
      fullscreenOptions={{ enable: controls }} style={styles.fill} />
    {!!error && <Text style={{ position: "absolute", alignSelf: "center", top: 20, color: "#fff" }}>Could not play this video.</Text>}
    {!controls && <VideoActions key={uri} player={player} position={overlayPosition} />}
  </View>;
}

function VideoActions({ player, position = { right: 10, bottom: 10 } }) {
  const { isPlaying } = useEvent(player, "playingChange", { isPlaying: player.playing });
  const { muted } = useEvent(player, "mutedChange", { muted: player.muted });
  return <View style={[{ position: "absolute", gap: 5 }, position]}>
    <IconButton name={isPlaying ? "pause" : "play"} label={isPlaying ? "Pause" : "Play"} color="#fff"
      style={{ backgroundColor: "#160e208c", borderRadius: 24 }} onPress={() => isPlaying ? player.pause() : player.play()} />
    <IconButton name={muted ? "volume-mute" : "volume-high"} label={muted ? "Unmute" : "Mute"} color="#fff"
      style={{ backgroundColor: "#160e208c", borderRadius: 24 }} onPress={() => { player.muted = !muted; }} />
  </View>;
}

export function MediaPreview({ uri, video, active, style }) {
  const c = useColors();
  if (!uri) return null;
  const shape = [{ height: 260, borderRadius: 14, backgroundColor: c.soft }, style];
  return video ? <Video key={uri} uri={uri} active={active} style={shape} /> :
    <Image source={{ uri }} resizeMode="cover" style={shape} />;
}
