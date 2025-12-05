import { useIsFocused } from "@react-navigation/native";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Pressable, ScrollView, View } from "react-native";
import { request } from "../api";
import { Avatar, Button, Field, Icon, Status } from "../components/ui";
import { pickMedia, uploadMedia } from "../media";
import { usePage, useSession, useSocketEvent } from "../state";
import { styles, Text, useColors } from "../theme";
import { MediaGrid, PageFooter } from "./Feeds";
import { UserRow } from "./Item";

function useFollow() {
  const { profile, setProfile, refreshTab } = useSession();
  const [pending, setPending] = useState(null);
  const [error, setError] = useState("");
  async function toggle(uid) {
    if (pending) return;
    setPending(uid);
    setError("");
    try {
      const { following } = await request(`/api/users/${encodeURIComponent(uid)}/follow`, { method: "POST" });
      setProfile(current => ({
        ...current, following: following
          ? Array.from(new Set([...(current.following || []), uid]))
          : (current.following || []).filter(id => id !== uid),
      }));
      refreshTab("Home");
      return following;
    } catch (err) { setError(err.message); }
    finally { setPending(null); }
  }
  return { toggle, pending, error, follows: uid => Boolean(profile.following?.includes(uid)) };
}

export function Profile({ route, navigation }) {
  const c = useColors();
  const { profile } = useSession();
  const uid = route.params?.uid || profile.uid;
  const own = profile.uid === uid;
  const focused = useIsFocused();
  const [remote, setRemote] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState("Posts");
  const member = own ? profile : remote?.uid === uid ? remote : null;
  const follow = useFollow();

  useEffect(() => {
    if (own || !focused) return;
    const controller = new AbortController();
    setError("");
    request(`/api/users/${encodeURIComponent(uid)}`, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setRemote(data); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [attempt, focused, own, uid]);

  const id = encodeURIComponent(uid);
  const paths = {
    Posts: `/api/posts/user/${id}?limit=18`, Reels: `/api/reels/user/${id}?limit=18`,
  };
  const postsPage = usePage(paths.Posts);
  const reelsPage = usePage(tab === "Reels" ? paths.Reels : null);
  const savedPosts = usePage(own && tab === "Saved" ? "/api/posts/saved?limit=18" : null);
  const savedReels = usePage(own && tab === "Saved" ? "/api/reels/saved?limit=18" : null);
  const { refresh: refreshPosts, remove: removePost } = savedPosts;
  const { refresh: refreshReels, remove: removeReel } = savedReels;
  const refreshSaved = useCallback(() => { refreshPosts(); refreshReels(); }, [refreshPosts, refreshReels]);
  const saved = {
    items: [...savedPosts.items, ...savedReels.items].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
    cursor: savedPosts.cursor || savedReels.cursor,
    phase: savedPosts.phase || savedReels.phase,
    error: savedPosts.error || savedReels.error,
    refresh: refreshSaved,
    more: () => {
      if ((savedPosts.error && !savedPosts.cursor) || (savedReels.error && !savedReels.cursor)) {
        refreshSaved();
        return;
      }
      savedPosts.more();
      savedReels.more();
    },
  };
  const page = tab === "Posts" ? postsPage : tab === "Reels" ? reelsPage : saved;
  const { refresh, remove } = page;
  const seen = useRef(false);
  const wasFocused = useRef(false);
  useEffect(() => {
    if (focused && !wasFocused.current && seen.current) refresh();
    if (focused) seen.current = true;
    wasFocused.current = focused;
  }, [focused, refresh]);
  const { remove: removeProfilePost } = postsPage;
  useSocketEvent("post-deleted", useCallback(event => {
    removeProfilePost(event.postId);
    removePost(event.postId);
  }, [removeProfilePost, removePost]));
  useSocketEvent("reel-deleted", useCallback(event => {
    remove?.(event.reelId);
    removeReel(event.reelId);
  }, [remove, removeReel]));

  if (!member) return <Status loading={!error} error={error} retry={() => setAttempt(attempt + 1)} />;
  const tabs = own ? ["Posts", "Reels", "Saved"] : ["Posts", "Reels"];
  const tabIcons = { Posts: "grid-outline", Reels: "film-outline", Saved: "bookmark-outline" };
  const stats = [
    { name: "posts", count: member.postCount ?? (postsPage.cursor ? `${postsPage.items.length}+` : postsPage.items.length) },
    ...["followers", "following"].map(type => ({ name: type, count: member[type]?.length || 0,
      onPress: () => navigation.push("People", { uid, type, title: type === "followers" ? "Followers" : "Following" }) })),
  ];
  return <MediaGrid page={page} empty={tab === "Saved" ? "No saved items" : `No ${tab.toLowerCase()} yet.`}
    onOpen={item => navigation.push("Item", { item })}
    header={<View style={{ paddingTop: 28, paddingBottom: 14, gap: 18 }}>
      <View style={[styles.row, { alignItems: "flex-start", gap: 20 }]}>
        <Avatar url={member.photoURL} name={member.username} size={80} />
        <View style={[styles.fill, { gap: 10, alignItems: "flex-start" }]}>
          <Text numberOfLines={1} style={[styles.title, { color: c.text, fontSize: 20, fontWeight: "600", maxWidth: "100%" }]}>{member.username}</Text>
          {own ? <Button label="Edit profile" onPress={() => navigation.navigate("EditProfile")} secondary /> :
        <Button label={follow.follows(uid) ? "Following" : "Follow"} disabled={Boolean(follow.pending)}
          secondary={follow.follows(uid)} onPress={async () => {
            const following = await follow.toggle(uid);
            if (following === undefined) return;
            setRemote(previous => {
              if (previous?.uid !== uid) return previous;
              const followers = previous.followers || [];
              return { ...previous, followers: following ? Array.from(new Set([...followers, profile.uid])) : followers.filter(id => id !== profile.uid) };
            });
          }} />}
          {!!follow.error && <Status error={follow.error} />}
          <View style={[styles.row, { flexWrap: "wrap", gap: 15 }]}>
            {stats.map(({ name, count, onPress }) => <Pressable key={name} accessibilityRole={onPress ? "button" : undefined}
              disabled={!onPress} style={{ alignItems: "center", minHeight: 44, justifyContent: "center" }} onPress={onPress}>
              <Text style={[styles.body, { color: c.text, fontWeight: "800" }]}>{count}</Text>
              <Text style={[styles.small, { color: c.text }]}>{name}</Text>
            </Pressable>)}
          </View>
          {!!member.displayName && <Text style={[styles.body, { color: c.text, fontWeight: "700" }]}>{member.displayName}</Text>}
          {!!member.bio && <Text style={[styles.body, { color: c.text }]}>{member.bio}</Text>}
        </View>
      </View>
      <View style={{ flexDirection: "row", borderTopWidth: 1, borderColor: c.line }}>
        {tabs.map(name => <Pressable key={name} accessibilityRole="tab" accessibilityState={{ selected: tab === name }}
          onPress={() => setTab(name)} style={[styles.row, { flex: 1, gap: 5, minHeight: 46, justifyContent: "center",
            borderTopWidth: 2, borderTopColor: tab === name ? c.text : "transparent" }]}>
          <Icon name={tabIcons[name]} color={tab === name ? c.text : c.muted} size={15} />
          <Text style={{ color: tab === name ? c.text : c.muted, fontWeight: "600", fontSize: 12, letterSpacing: 0.5 }}>{name.toUpperCase()}</Text>
        </Pressable>)}
      </View>
      {own && tab === "Reels" && <View style={{ alignSelf: "flex-end" }}>
        <Button label="New Reel" icon="film-outline" onPress={() => navigation.navigate("Create", { kind: "reel" })} secondary />
      </View>}
    </View>} />;
}

export function People({ route, navigation }) {
  const { uid, type } = route.params;
  const follow = useFollow();
  const page = usePage(type ? `/api/users/${encodeURIComponent(uid)}/${type}` : "/api/users/suggestions");
  return <FlatList data={page.items} keyExtractor={item => item._id} contentContainerStyle={styles.content}
    onEndReachedThreshold={0.4} onEndReached={() => { if (!page.error) page.more(); }}
    refreshing={page.phase === "refresh"} onRefresh={page.refresh}
    ListHeaderComponent={follow.error ? <Status error={follow.error} /> : null}
    ListFooterComponent={<PageFooter page={page} empty={type ? "No people to show yet." : "No suggestions right now."} />}
    renderItem={({ item }) => <UserRow user={item} onPress={() => navigation.push("Profile", { uid: item.uid })}
      action={!type && <Button label={follow.follows(item.uid) ? "Following" : "Follow"} secondary={follow.follows(item.uid)}
        disabled={Boolean(follow.pending)} onPress={() => follow.toggle(item.uid)} />} />} />;
}

export function EditProfile({ navigation }) {
  const { profile, setProfile } = useSession();
  const [username, setUsername] = useState(profile.username);
  const [displayName, setDisplayName] = useState(profile.displayName || "");
  const [bio, setBio] = useState(profile.bio || "");
  const [asset, setAsset] = useState(null);
  const [uploaded, setUploaded] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function choosePhoto() {
    try {
      const selected = await pickMedia(["images"]);
      if (selected) { setAsset(selected); setUploaded(null); }
    } catch (err) { setError(err.message); }
  }

  async function save() {
    setBusy(true);
    setError("");
    try {
      let photoURL = uploaded;
      if (asset && !photoURL) {
        photoURL = (await uploadMedia(asset)).url;
        setUploaded(photoURL);
      }
      const body = { username: username.trim(), displayName: displayName.trim(), bio: bio.trim(), ...(photoURL && { photoURL }) };
      setProfile(await request("/api/users/me", { method: "PUT", body }));
      navigation.goBack();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
    <View style={styles.row}><Avatar url={asset?.uri || profile.photoURL} name={username} size={70} />
      <Button label="Change photo" onPress={choosePhoto} disabled={busy} secondary /></View>
    <Field label="Username" value={username} onChangeText={setUsername} editable={!busy} autoCapitalize="none" autoCorrect={false} maxLength={28} />
    <Field label="Display name" value={displayName} onChangeText={setDisplayName} editable={!busy} maxLength={80} />
    <Field label="Bio" value={bio} onChangeText={setBio} multiline editable={!busy} maxLength={500} />
    {!!error && <Status error={error} />}
    <Button label={busy ? "Saving…" : "Save profile"} onPress={save} disabled={busy || !username.trim()} />
  </ScrollView>;
}
