import { useIsFocused } from "@react-navigation/native";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, FlatList, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, View } from "react-native";
import { request } from "../api";
import { Avatar, Button, Field, Icon, IconButton, Status, timeAgo, Video } from "../components/ui";
import { thumbnail } from "../media";
import { author, useSession, useSocketEvent } from "../state";
import { styles, Text, useColors } from "../theme";

const isReel = item => Boolean(item.videoURL);
const itemApi = item => `/api/${isReel(item) ? "reels" : "posts"}/${item._id}`;
const commentApi = item => `/api/comments/${isReel(item) ? "reel/" : ""}${item._id}`;

export function UserRow({ user, onPress, action }) {
  const c = useColors();
  return <View style={[styles.between, { minHeight: 52 }]}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${user.username}'s profile`} onPress={onPress} style={[styles.row, styles.fill]}>
      <Avatar url={user.photoURL} name={user.username} />
      <View style={styles.fill}>
        <Text numberOfLines={1} style={[styles.body, { color: c.text, fontWeight: "700" }]}>{user.username}</Text>
        {!!user.displayName && <Text numberOfLines={1} style={[styles.small, { color: c.muted }]}>{user.displayName}</Text>}
      </View>
    </Pressable>
    {action}
  </View>;
}

export function Tile({ item, onPress }) {
  const c = useColors();
  const url = thumbnail(item);
  const video = isReel(item) || item.mediaType === "video";
  return <Pressable accessibilityRole="button" accessibilityLabel={`Open ${video ? "video" : "post"} by ${item.username}`}
    onPress={onPress} style={{ flex: 1, maxWidth: "33.333%", aspectRatio: 1, margin: 2, borderRadius: 9,
      overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: c.soft }}>
    {url ? <Image source={{ uri: url }} style={{ width: "100%", height: "100%" }} /> : <Icon name={video ? "play" : "image-outline"} color={c.muted} />}
    {video && !!url && <View style={{ position: "absolute", right: 5, top: 5, backgroundColor: "#160e2099", borderRadius: 6, padding: 4 }}>
      <Icon name="play" size={13} color="#fff" />
    </View>}
  </Pressable>;
}

export function ItemCard({ item, navigation, onDelete, onSaved, active = true, reelHeight }) {
  const c = useColors();
  const { user, refreshTab } = useSession();
  const reel = isReel(item);
  const idField = reel ? "reelId" : "postId";
  const id = item._id;
  const [liked, setLiked] = useState(item.likes?.includes(user.uid) || false);
  const [likes, setLikes] = useState(item.likeCount || 0);
  const [saved, setSaved] = useState(item.savedBy?.includes(user.uid) || false);
  const [comments, setComments] = useState(item.commentCount || 0);
  const [pending, setPending] = useState({});
  const [deleted, setDeleted] = useState(false);
  const lastTap = useRef(0);

  const likeEvent = useCallback(event => {
    if (event[idField] !== id) return;
    setLikes(event.likeCount);
    setLiked(event.likes?.includes(user.uid) || false);
  }, [id, idField, user.uid]);
  const commentEvent = useCallback(event => {
    if (event[idField] === id) setComments(event.commentCount);
  }, [id, idField]);
  const deleteEvent = useCallback(event => {
    if (event[idField] === id) {
      setDeleted(true);
      onDelete?.(id);
    }
  }, [id, idField, onDelete]);
  useSocketEvent(reel ? "reel-updated" : "post-updated", likeEvent);
  useSocketEvent(reel ? "reel-comment" : "new-comment", commentEvent);
  useSocketEvent(reel ? "reel-deleted" : "post-deleted", deleteEvent);

  useEffect(() => {
    setLikes(item.likeCount || 0);
    setLiked(item.likes?.includes(user.uid) || false);
  }, [item.likeCount, item.likes, user.uid]);
  useEffect(() => { setSaved(item.savedBy?.includes(user.uid) || false); }, [item.savedBy, user.uid]);
  useEffect(() => { setComments(item.commentCount || 0); }, [item.commentCount]);

  async function act(action) {
    if (pending[action]) return;
    setPending(p => ({ ...p, [action]: true }));
    try {
      if (action === "delete") {
        await request(itemApi(item), { method: "DELETE" });
        setDeleted(true);
        onDelete?.(id);
        refreshTab(reel ? "Reels" : "Home");
        return;
      }
      const result = await request(`${itemApi(item)}/${action}`, { method: "POST" });
      if (action === "like") {
        setLiked(result.liked);
        setLikes(result.likeCount);
      } else {
        setSaved(result.saved);
        onSaved?.(id, result.saved);
      }
    } catch (error) { Alert.alert("Could not update this post", error.message); }
    finally { setPending(p => ({ ...p, [action]: false })); }
  }

  if (deleted) return <Status empty="This post has been deleted." />;
  const media = item.videoURL || item.imageURL;
  const video = reel || item.mediaType === "video";
  const openProfile = () => navigation.navigate("Profile", { uid: item.uid });
  const openComments = () => navigation.navigate("Comments", { item });
  const openContext = () => navigation.navigate("Context", { item });
  const share = () => Share.share({
    message: [item.caption, media].filter(Boolean).join("\n") || `A Snapgram post by ${item.username}`,
  }).catch(error => Alert.alert("Could not share", error.message));
  const confirmDelete = () => Alert.alert(reel ? "Delete reel?" : "Delete post?", "This permanently deletes it from Snapgram.", [
    { text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => act("delete") },
  ]);
  const like = { name: liked ? "heart" : "heart-outline", label: liked ? "Unlike" : "Like", checked: liked,
    color: liked ? c.danger : undefined, disabled: pending.like, onPress: () => act("like") };
  const bookmark = { name: saved ? "bookmark" : "bookmark-outline", label: saved ? "Remove bookmark" : "Save",
    checked: saved, color: saved ? c.accent : undefined, disabled: pending.save, onPress: () => act("save") };

  if (reelHeight) return <View style={{ height: reelHeight, backgroundColor: "#000" }}>
    <Video key={media} uri={media} active={active} loop autoPlay controls={false}
      fit="cover" style={styles.fill} overlayPosition={{ top: 12, left: 12 }} />
    <View style={{ position: "absolute", right: 8, bottom: Math.min(140, Math.max(96, reelHeight * 0.18)), alignItems: "center", gap: 2 }}>
      <ReelAction name="sparkles-outline" label="Explain Context" onPress={openContext} />
      <ReelAction {...like} count={likes || undefined} />
      <ReelAction name="chatbubble-outline" label="Comments" onPress={openComments} count={comments || undefined} />
      <ReelAction name="paper-plane-outline" label="Share" onPress={share} />
      <ReelAction {...bookmark} count={saved ? "Saved" : "Save"} />
      {item.uid === user.uid && <ReelAction name="trash-outline" label="Delete" onPress={confirmDelete} disabled={pending.delete} />}
    </View>
    <View style={{ position: "absolute", bottom: 18, left: 14, right: 68, gap: 8, alignItems: "flex-start" }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${item.username}'s profile`}
        onPress={openProfile} style={styles.row}>
        <Avatar url={item.photoURL} name={item.username} size={32} />
        <Text numberOfLines={1} style={[styles.body, reelText, { fontWeight: "800" }]}>@{item.username}</Text>
      </Pressable>
      {!!item.caption && <Text style={[styles.body, reelText]} numberOfLines={3}>{item.caption}</Text>}
    </View>
  </View>;

  return <View style={{ backgroundColor: c.card, borderColor: c.line, borderWidth: 1, borderRadius: 12, overflow: "hidden" }}>
    <View style={[styles.between, { paddingHorizontal: 14, paddingVertical: 8 }]}>
      <UserRow user={{ ...item, displayName: timeAgo(item.createdAt) }} onPress={() => navigation.navigate("Profile", { uid: item.uid })} />
      {item.uid === user.uid && <IconButton name="trash-outline" label="Delete" disabled={pending.delete}
        onPress={confirmDelete} />}
    </View>
    {!!media && (video ? <Video key={media} uri={media} active={active} loop={reel}
      style={{ aspectRatio: reel ? 9 / 13 : 1 }} /> :
      <Pressable accessibilityLabel="Post photo" accessibilityHint="Double tap to like" onPress={() => {
        const now = Date.now();
        if (now - lastTap.current < 280 && !liked) act("like");
        lastTap.current = now;
      }}><Image source={{ uri: media }} style={{ width: "100%", aspectRatio: 1, backgroundColor: c.soft }} resizeMode="cover" /></Pressable>)}
    <View style={{ paddingHorizontal: 9, paddingBottom: 10 }}>
      <View style={styles.between}>
        <View style={[styles.row, { gap: 0 }]}>
          <IconButton {...like} />
          <IconButton name="chatbubble-outline" label="Comments" onPress={openComments} />
          <IconButton name="paper-plane-outline" label="Share" onPress={share} />
          <IconButton name="sparkles-outline" label="Explain Context" onPress={openContext} />
        </View>
        <IconButton {...bookmark} />
      </View>
      <Text style={[styles.body, { color: c.text, paddingHorizontal: 6, fontWeight: "800" }]}>
        {likes} {likes === 1 ? "like" : "likes"}
      </Text>
      {!!item.caption && <Text style={[styles.body, { color: c.text, paddingHorizontal: 6, marginTop: 4 }]}>
        <Text style={{ fontWeight: "800" }}>{item.username}</Text>{" "}{item.caption}
      </Text>}
      {comments > 0 && <Pressable accessibilityRole="button" hitSlop={5} onPress={openComments} style={{ padding: 6 }}>
        <Text style={[styles.small, { color: c.muted }]}>View all {comments} {comments === 1 ? "comment" : "comments"}</Text>
      </Pressable>}
    </View>
  </View>;
}

const reelText = { color: "#fff", textShadowColor: "#000", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 };

function ReelAction({ count, color = "#fff", ...props }) {
  return <View style={{ alignItems: "center" }}>
    <IconButton color={color} size={26} {...props} />
    {count !== undefined && <Text style={[styles.small, reelText, { fontWeight: "700", marginTop: -5 }]}>{count}</Text>}
  </View>;
}

export function ItemDetail({ route, navigation }) {
  const active = useIsFocused();
  const { refreshTab } = useSession();
  const item = route.params.item;
  useSocketEvent(isReel(item) ? "reel-deleted" : "post-deleted", useCallback(event => {
    if ((event.reelId || event.postId) === item._id && navigation.isFocused()) navigation.goBack();
  }, [item._id, navigation]));
  return <ScrollView contentContainerStyle={styles.content}>
    <ItemCard item={item} navigation={navigation} active={active} onDelete={() => {
      refreshTab(isReel(item) ? "Reels" : "Home");
      if (navigation.isFocused()) navigation.goBack();
    }} />
  </ScrollView>;
}

export function Comments({ route, navigation }) {
  const c = useColors();
  const { profile } = useSession();
  const { item } = route.params;
  const reel = isReel(item);
  const [rows, setRows] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [sendError, setSendError] = useState("");
  const inFlight = useRef(null);

  const merge = useCallback(comments => setRows(current => {
    const combined = new Map([...current, ...comments].map(comment => [comment._id, comment]));
    return Array.from(combined.values()).sort((a, b) => String(a._id).localeCompare(String(b._id)));
  }), []);
  useSocketEvent(reel ? "reel-comment" : "new-comment", useCallback(event => {
    if ((event.reelId || event.postId) === item._id) merge([event.comment]);
  }, [item._id, merge]));

  const load = useCallback(async (older) => {
    if (inFlight.current) return;
    const controller = new AbortController();
    inFlight.current = controller;
    setLoading(true);
    setLoadError("");
    try {
      const url = `${commentApi(item)}${older ? `?cursor=${encodeURIComponent(older)}` : ""}`;
      const page = await request(url, { signal: controller.signal });
      if (controller.signal.aborted) return;
      merge(reel ? page : page.data);
      setCursor(page.nextCursor || null);
    } catch (error) {
      if (!controller.signal.aborted) setLoadError(error.message);
    } finally {
      if (inFlight.current === controller) inFlight.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [item, merge, reel]);

  useEffect(() => {
    load();
    return () => {
      inFlight.current?.abort();
      inFlight.current = null;
    };
  }, [load]);

  async function send() {
    if (sending || !text.trim()) return;
    setSending(true);
    setSendError("");
    try {
      const comment = await request(commentApi(item), { method: "POST", body: { ...author(profile), text: text.trim() } });
      merge([comment]);
      setText("");
    } catch (error) { setSendError(error.message); }
    finally { setSending(false); }
  }

  return <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.fill}>
    <FlatList data={rows} keyExtractor={row => row._id} contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={cursor && !loading && !loadError ? <Button label="Load earlier comments" onPress={() => load(cursor)} secondary /> : null}
      ListEmptyComponent={!loading && !loadError ? <Status empty="No comments yet." /> : null}
      ListFooterComponent={<Status error={loadError} loading={loading} retry={() => load(cursor)} />}
      renderItem={({ item: row }) => <View style={[styles.row, { alignItems: "flex-start" }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Open ${row.username}'s profile`} onPress={() => navigation.navigate("Profile", { uid: row.uid })}>
          <Avatar url={row.photoURL} name={row.username} size={36} />
        </Pressable>
        <View style={styles.fill}>
          <Text style={[styles.small, { color: c.muted }]}>{row.username} · {timeAgo(row.createdAt)}</Text>
          <Text style={[styles.body, { color: c.text }]}>{row.text}</Text>
        </View>
      </View>} />
    <View style={[styles.content, { paddingBottom: 22, borderTopWidth: 1, borderColor: c.line }]}>
      {!!sendError && <Text accessibilityLiveRegion="polite" style={{ color: c.danger }}>{sendError}</Text>}
      <View style={styles.row}>
        <View style={styles.fill}><Field placeholder="Write a comment" value={text} onChangeText={setText} editable={!sending} onSubmitEditing={send} /></View>
        <Button label={sending ? "Sending…" : "Send"} onPress={send} disabled={sending || !text.trim()} />
      </View>
    </View>
  </KeyboardAvoidingView>;
}
