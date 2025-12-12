import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, View } from "react-native";
import { request } from "../api";
import { Avatar, Button, Field, IconButton, MediaPreview, Status, timeAgo } from "../components/ui";
import { captionImage, explainMedia, pickMedia, uploadMedia } from "../media";
import { author, useSession } from "../state";
import { styles, Text, useColors } from "../theme";

const kinds = { post: "Post", reel: "Reel", story: "Story" };

export function Composer({ route, navigation }) {
  const c = useColors();
  const { profile, refreshTab } = useSession();
  const [kind, setKind] = useState(route.params?.kind || "post");
  const [asset, setAsset] = useState(null);
  const [uploaded, setUploaded] = useState(null);
  const [caption, setCaption] = useState("");
  const [working, setWorking] = useState("");
  const [error, setError] = useState("");
  const focused = useIsFocused();
  const reel = kind === "reel";
  const story = kind === "story";

  function selectKind(next) {
    setKind(next);
    setAsset(null);
    setUploaded(null);
    setError("");
  }

  async function select() {
    setError("");
    setWorking("Opening library…");
    try {
      const selection = await pickMedia(story ? ["images"] : reel ? ["videos"] : ["images", "videos"]);
      if (selection) { setAsset(selection); setUploaded(null); }
    } catch (err) { setError(err.message); }
    finally { setWorking(""); }
  }

  async function generateCaption() {
    setError("");
    setWorking("Generating caption…");
    try {
      const imageBase64 = await captionImage(asset);
      const data = await request("/api/posts/generate-caption", { method: "POST", body: { imageBase64 } });
      setCaption(data.caption || "");
    } catch (err) { setError(err.message); }
    finally { setWorking(""); }
  }

  async function publish() {
    setError("");
    setWorking("Uploading…");
    try {
      let media = uploaded;
      const checkPost = !reel && !story;
      if (!media) {
        if (checkPost && asset.type === "video") {
          setWorking("Checking video preview…");
          await verifyPost(await captionImage(asset));
        }
        media = await uploadMedia(asset, progress => setWorking(`Uploading ${progress}%…`));
        setUploaded(media);
      }
      if (checkPost && media.mediaType === "image") {
        setWorking("Checking image…");
        await verifyPost(media.url).catch(err => {
          if (err.status === 422) setUploaded(null);
          throw err;
        });
      }
      setWorking("Publishing…");
      const base = author(profile);
      const body = story ? { ...base, imageURL: media.url } : reel
        ? { ...base, videoURL: media.url, caption: caption.trim() }
        : { ...base, imageURL: media.url, mediaType: media.mediaType, caption: caption.trim() };
      const path = story ? "/api/stories" : reel ? "/api/reels" : "/api/posts";
      await request(path, { method: "POST", body });
      const screen = reel ? "Reels" : "Home";
      refreshTab(screen);
      if (navigation.isFocused()) {
        navigation.goBack();
        navigation.navigate("Tabs", { screen });
      }
    } catch (err) { setError(err.message); }
    finally { setWorking(""); }
  }

  async function verifyPost(imageURL) {
    const moderation = await request("/api/posts/moderate-image", { method: "POST", body: { imageURL } });
    if (!moderation.safe) {
      throw Object.assign(new Error(moderation.reasons?.join(", ") || "This media could not be shared."), { status: 422 });
    }
  }

  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
    <View style={[styles.row, { flexWrap: "wrap" }]}>
      {Object.entries(kinds).map(([id, name]) => <Button key={id} label={name}
        disabled={Boolean(working)} secondary={kind !== id} onPress={() => selectKind(id)} />)}
    </View>
    {asset ? <MediaPreview uri={asset.uri} video={asset.type === "video"} active={focused} /> :
      <View style={{ padding: 28, borderWidth: 1, borderStyle: "dashed", borderColor: c.line, borderRadius: 16 }}>
        <Text style={[styles.body, { color: c.muted, textAlign: "center" }]}>
          {story ? "Choose a photo for your story." : reel ? "Choose a video for your reel." : "Choose a photo or video to share."}
        </Text>
      </View>}
    <Button label={asset ? "Change media" : "Open photo library"} icon="images-outline" onPress={select} disabled={Boolean(working)} secondary />
    {!story && <>
      <Field label="Caption" value={caption} onChangeText={setCaption} editable={!working} multiline maxLength={3000} placeholder="Write a caption" />
      <Button label="Generate caption" icon="sparkles-outline" onPress={generateCaption} disabled={!asset || Boolean(working)} secondary />
    </>}
    {!!error && <Status error={error} />}
    <Button label={working || `Share ${kinds[kind].toLowerCase()}`} onPress={publish} disabled={!asset || Boolean(working)} />
  </ScrollView>;
}

export function Story({ route, navigation }) {
  const { group } = route.params;
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const current = group.stories[index];
  const next = useCallback(() => {
    if (index + 1 < group.stories.length) {
      setProgress(0);
      setIndex(index + 1);
    } else navigation.goBack();
  }, [group.stories.length, index, navigation]);

  useFocusEffect(useCallback(() => {
    const start = Date.now();
    const timer = setInterval(() => setProgress(Math.min(100, (Date.now() - start) / 55)), 90);
    const advance = setTimeout(next, 5500);
    return () => { clearInterval(timer); clearTimeout(advance); };
  }, [next]));

  return <View style={{ flex: 1, backgroundColor: "#171218", padding: 12, gap: 13 }}>
    <View style={[styles.row, { gap: 4 }]}>
      {group.stories.map((story, i) => <View key={story._id} style={{ flex: 1, height: 3, backgroundColor: "#594756" }}>
        <View style={{ height: 3, width: `${i < index ? 100 : i === index ? progress : 0}%`, backgroundColor: "#f4c9ab" }} />
      </View>)}
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${group.username}'s profile`} style={styles.row}
      onPress={() => navigation.navigate("Profile", { uid: group.uid })}>
      <Avatar url={group.photoURL} name={group.username} />
      <Text style={{ color: "#fff", fontWeight: "700" }}>{group.username}</Text>
      <Text style={{ color: "#d9bfcf" }}>{timeAgo(current?.createdAt)}</Text>
    </Pressable>
    {!!current?.imageURL && <Image source={{ uri: current.imageURL }} style={styles.fill} resizeMode="contain" />}
    <View style={styles.between}>
      <IconButton name="chevron-back" label="Previous story" color="#fff" disabled={index === 0} onPress={() => { setProgress(0); setIndex(index - 1); }} />
      <IconButton name="chevron-forward" label="Next story" color="#fff" onPress={next} />
    </View>
  </View>;
}

function openSource(url) {
  if (!/^https?:\/\//i.test(url || "")) return;
  Linking.openURL(url).catch(() => Alert.alert("Could not open this link"));
}

function Explanation({ result }) {
  const c = useColors();
  const pieces = [];
  let cursor = 0;
  for (const citation of [...(result.citations || [])].sort((a, b) => a.endIndex - b.endIndex)) {
    if (citation.endIndex < cursor || citation.endIndex > result.explanation.length) continue;
    pieces.push(result.explanation.slice(cursor, citation.endIndex));
    cursor = citation.endIndex;
    for (const id of citation.sourceIds) {
      const source = result.sources?.find(entry => entry.id === id);
      if (source) pieces.push(<Text key={`${pieces.length}-${id}`} accessibilityRole="link" style={{ color: c.accent, fontWeight: "700" }}
        onPress={() => openSource(source.url)}>{` [${id}]`}</Text>);
    }
  }
  pieces.push(result.explanation.slice(cursor));
  return <View style={{ gap: 10 }}>
    {result.mediaAnalysis === "sampled-frames" && <Text style={[styles.small, { color: c.muted }]}>Based on sampled frames. Audio and motion were unavailable.</Text>}
    {result.searchUnavailable && <Text style={[styles.small, { color: c.muted }]}>Web search was unavailable for this explanation.</Text>}
    <Text selectable style={[styles.body, { color: c.text }]}>{pieces.map(part =>
      typeof part === "string" ? part.replace(/^#{1,3}\s+/gm, "").replace(/\*\*/g, "") : part)}</Text>
    {!!result.sources?.length && <Text accessibilityRole="header" style={[styles.title, { color: c.text }]}>Sources</Text>}
    {result.sources?.map(source => <Pressable key={source.id} accessibilityRole="link" style={{ minHeight: 44, justifyContent: "center" }}
      onPress={() => openSource(source.url)}>
      <Text style={[styles.body, { color: c.accent }]}>{source.id}. {source.title}</Text>
    </Pressable>)}
  </View>;
}

export function Context({ route }) {
  const { item } = route.params || {};
  const [asset, setAsset] = useState(null);
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(null);
  const focused = useIsFocused();

  const explain = useCallback(async (selection, text) => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setError("");
    setResult(null);
    setBusy(true);
    try {
      const response = await explainMedia({ item, asset: selection, question: text, signal: controller.signal });
      if (!controller.signal.aborted) setResult(response);
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message);
    } finally {
      if (pending.current === controller) pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }, [item]);

  useEffect(() => {
    if (item) explain(null, "");
    return () => { pending.current?.abort(); pending.current = null; };
  }, [explain, item]);

  async function select() {
    try {
      const selection = await pickMedia(["images", "videos"]);
      if (selection) { setAsset(selection); setResult(null); setError(""); }
    } catch (err) { setError(err.message); }
  }

  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
    <MediaPreview uri={item?.videoURL || item?.imageURL || asset?.uri} active={focused}
      video={Boolean(item?.videoURL || item?.mediaType === "video" || asset?.type === "video")} />
    {!item && <Button label={asset ? "Choose different media" : "Choose a photo or video"} onPress={select} disabled={busy} icon="images-outline" secondary />}
    <Field label="Question (optional)" value={question} onChangeText={setQuestion} multiline maxLength={500} editable={!busy}
      placeholder="What reference or joke should Snapgram explain?" />
    <Button label={busy ? "Explaining…" : result ? "Explain again" : "Explain Context"}
      onPress={() => explain(asset, question)} disabled={busy || (!asset && !item)} />
    <Status loading={busy} error={error} />
    {!!result && <Explanation result={result} />}
  </ScrollView>;
}

export function Chat({ route }) {
  const c = useColors();
  const { item, page } = route.params || {};
  const [history, setHistory] = useState([]);
  const [text, setText] = useState("");
  const [asset, setAsset] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const scroll = useRef(null);
  const pending = useRef(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function choose() {
    try {
      const selection = await pickMedia(["images"]);
      if (selection) setAsset(selection);
    } catch (err) { setError(err.message); }
  }

  async function send() {
    if (pending.current || !text.trim()) return;
    const controller = new AbortController();
    pending.current = controller;
    const messages = [...history, { role: "user", content: text.trim() }];
    setBusy(true);
    setError("");
    try {
      const body = { messages: messages.slice(-20), pageContext: page || "Snapgram mobile" };
      if (asset) body.screenshotDataURL = await captionImage(asset);
      else if (item?.imageURL && item.mediaType !== "video") body.imageURL = item.imageURL;
      const { reply } = await request("/api/chatbot/chat", { method: "POST", body, signal: controller.signal });
      if (controller.signal.aborted) return;
      setHistory([...messages, { role: "assistant", content: reply }]);
      setText("");
      setAsset(null);
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message);
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
    <ScrollView ref={scroll} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
      keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      {!history.length && <Text style={[styles.body, { color: c.muted }]}>Ask Snap AI a question or attach a screenshot.</Text>}
      {history.map((message, i) => <View key={i} style={{ maxWidth: "92%", borderRadius: 14, padding: 13,
        alignSelf: message.role === "user" ? "flex-end" : "flex-start", backgroundColor: message.role === "user" ? c.soft : c.card }}>
        <Text selectable style={[styles.body, { color: c.text }]}>{message.content}</Text>
      </View>)}
      <Status loading={busy} error={error} />
    </ScrollView>
    <View style={[styles.content, { borderTopWidth: 1, borderColor: c.line, paddingBottom: 22 }]}>
      {!!asset && <View style={styles.row}>
        <Image source={{ uri: asset.uri }} style={{ width: 42, height: 42, borderRadius: 6 }} />
        <Text numberOfLines={1} style={[styles.body, styles.fill, { color: c.text }]}>{asset.fileName || "Image attached"}</Text>
        <IconButton name="close" label="Remove attachment" onPress={() => setAsset(null)} disabled={busy} />
      </View>}
      <View style={styles.row}>
        <IconButton name="image-outline" label="Attach a screenshot" onPress={choose} disabled={busy} />
        <View style={styles.fill}><Field placeholder="Message Snap AI" value={text} onChangeText={setText}
          onSubmitEditing={send} editable={!busy} maxLength={2000} /></View>
        <Button label="Send" disabled={busy || !text.trim()} onPress={send} />
      </View>
    </View>
  </KeyboardAvoidingView>;
}

