import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Image, Pressable, ScrollView, View } from "react-native";
import { request } from "../api";
import { Avatar, Button, Field, Icon, Status, timeAgo } from "../components/ui";
import { usePage, useSession, useSocketEvent } from "../state";
import { styles, Text, useColors } from "../theme";
import { ItemCard, Tile, UserRow } from "./Item";

const itemKey = item => item._id;
const viewabilityConfig = { itemVisiblePercentThreshold: 65 };

export function PageFooter({ page, empty, detail }) {
  const loading = page.phase === "initial" || page.phase === "more";
  const c = useColors();
  if (page.items.length === 0 && !page.phase && !page.error && empty) {
    return <View style={{ alignItems: "center", borderWidth: 1, borderStyle: "dashed", borderColor: c.line,
      borderRadius: 12, paddingHorizontal: 24, paddingVertical: 50, gap: 8 }}>
      <Text style={[styles.title, { color: c.text, textAlign: "center" }]}>{empty}</Text>
      {!!detail && <Text style={[styles.body, { color: c.muted, textAlign: "center" }]}>{detail}</Text>}
    </View>;
  }
  return <Status loading={loading} error={page.error} retry={page.cursor ? page.more : page.refresh}
    empty={page.items.length === 0 && !page.phase ? empty : undefined} />;
}

export function MediaGrid({ page, empty, onOpen, header, footer }) {
  return <FlatList data={page.items} keyExtractor={itemKey} numColumns={3} onEndReachedThreshold={0.4}
    onEndReached={() => { if (!page.error) page.more(); }} onRefresh={page.refresh} refreshing={page.phase === "refresh"}
    contentContainerStyle={[styles.content, { gap: 0, paddingTop: 0, paddingBottom: 76 }]}
    ListHeaderComponent={header}
    renderItem={({ item }) => <Tile item={item} onPress={() => onOpen(item)} />}
    ListFooterComponent={<>
      <PageFooter page={page} empty={empty} />
      {footer && <View style={{ paddingTop: 14 }}>{footer}</View>}
    </>} />;
}

function useRevision(name, refresh) {
  const { revisions } = useSession();
  const current = revisions[name];
  const previous = useRef(current);
  useEffect(() => {
    if (previous.current !== current) refresh();
    previous.current = current;
  }, [current, refresh]);
}

export function Feed({ navigation }) {
  const c = useColors();
  const focused = useIsFocused();
  const { profile } = useSession();
  const [visible, setVisible] = useState(null);
  const [stories, setStories] = useState([]);
  const [storiesError, setStoriesError] = useState("");
  const page = usePage("/api/posts/feed?limit=10");
  const { refresh: refreshFeed, remove } = page;

  const storyRequest = useRef(null);
  const loadStories = useCallback(() => {
    storyRequest.current?.abort();
    const controller = new AbortController();
    storyRequest.current = controller;
    setStoriesError("");
    request("/api/stories", { signal: controller.signal }).then(groups => {
      if (!controller.signal.aborted) setStories(groups);
    }).catch(error => { if (!controller.signal.aborted) setStoriesError(error.message); });
  }, []);
  useEffect(() => {
    loadStories();
    return () => storyRequest.current?.abort();
  }, [loadStories, profile.following]);

  const refresh = useCallback(() => { loadStories(); refreshFeed(); }, [loadStories, refreshFeed]);
  useRevision("Home", refresh);
  useSocketEvent("new-story", loadStories);
  useSocketEvent("new-post", refreshFeed);
  useSocketEvent("post-deleted", useCallback(event => remove(event.postId), [remove]));
  const onViewableItemsChanged = useRef(({ viewableItems }) => setVisible(viewableItems[0]?.item._id || null)).current;
  return <FlatList data={page.items} keyExtractor={itemKey} keyboardShouldPersistTaps="handled"
    contentContainerStyle={[styles.content, { paddingTop: 28, paddingBottom: 76, maxWidth: 572, gap: 26 }]} onViewableItemsChanged={onViewableItemsChanged}
    onEndReachedThreshold={0.4} onEndReached={() => { if (!page.error) page.more(); }}
    onRefresh={refresh} refreshing={page.phase === "refresh"}
    ListHeaderComponent={<View style={{ borderBottomWidth: 1, borderColor: c.line, paddingBottom: 12, gap: 10 }}>
      <View style={{ gap: 8, marginBottom: 12 }}>
        <Text accessibilityRole="header" style={[styles.heading, { color: c.text }]}>Your daily scroll.</Text>
        <Text style={[styles.small, { color: c.muted, fontSize: 13 }]}>A little closer to your people.</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: "flex-start", gap: 12 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Add to your story"
          onPress={() => navigation.navigate("Create", { kind: "story" })} style={{ width: 64, alignItems: "center", gap: 5 }}>
          <View style={{ borderRadius: 32, padding: 3, borderWidth: 2, borderColor: c.line }}>
            <Avatar url={profile.photoURL} name={profile.username} size={52} />
            <View style={{ position: "absolute", right: -2, bottom: 0, backgroundColor: c.accent, borderRadius: 12, padding: 2 }}>
              <Icon name="add" color={c.onAccent} size={15} />
            </View>
          </View>
          <Text style={{ fontSize: 11, fontWeight: "600", color: c.text }}>Your story</Text>
        </Pressable>
        {stories.map((group) => <Pressable key={group.uid} accessibilityRole="button"
          accessibilityLabel={`View ${group.username}'s story`} onPress={() => navigation.navigate("Story", { group })}
          style={{ width: 64, alignItems: "center", gap: 5 }}>
          <View style={{ borderRadius: 32, padding: 3, borderWidth: 2, borderColor: c.accent, backgroundColor: c.card }}>
            <Avatar url={group.photoURL} name={group.username} size={52} />
          </View>
          <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: "600", color: c.text }}>{group.uid === profile.uid ? "You" : group.username}</Text>
        </Pressable>)}
        {!stories.length && !storiesError && <Text style={[styles.small, { color: c.muted, alignSelf: "center" }]}>No stories yet</Text>}
      </ScrollView>
      {!!storiesError && <Status error={storiesError} retry={loadStories} />}
    </View>}
    renderItem={({ item }) => <ItemCard item={item} navigation={navigation} active={focused && visible === item._id} onDelete={page.remove} />}
    ListFooterComponent={<PageFooter page={page} detail="Follow people to see their posts here." empty="Nothing here yet" />} />;
}

export function Explore({ navigation }) {
  const c = useColors();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState({ items: [], error: "", loading: false });
  const [attempt, setAttempt] = useState(0);
  const page = usePage("/api/posts/explore?limit=18");
  const { remove } = page;
  useSocketEvent("post-deleted", useCallback(event => remove(event.postId), [remove]));
  useEffect(() => {
    if (!query.trim()) return;
    const controller = new AbortController();
    setSearch({ items: [], error: "", loading: true });
    const timer = setTimeout(() => request(`/api/users/search?q=${encodeURIComponent(query.trim())}`, { signal: controller.signal })
      .then(items => { if (!controller.signal.aborted) setSearch({ items, error: "", loading: false }); })
      .catch(error => { if (!controller.signal.aborted) setSearch({ items: [], error: error.message, loading: false }); }), 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, attempt]);
  return <View style={styles.fill}>
    <View style={[styles.content, { paddingTop: 28 }]}>
      <View style={[styles.row, { backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderRadius: 10, paddingLeft: 14 }]}>
        <Icon name="search-outline" color={c.muted} size={20} />
        <View style={styles.fill}><Field placeholder="Search users…" value={query} onChangeText={setQuery} autoCapitalize="none"
          autoCorrect={false} returnKeyType="search" style={{ borderWidth: 0, paddingLeft: 0, backgroundColor: "transparent", fontSize: 14 }} /></View>
      </View>
      {!query.trim() && <Text accessibilityRole="header" style={[styles.body, { color: c.muted, fontWeight: "700" }]}>Top Posts</Text>}
    </View>
    {query.trim() ? <FlatList data={search.items} keyExtractor={itemKey} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingTop: 0 }]}
      renderItem={({ item }) => <UserRow user={item} onPress={() => navigation.navigate("Profile", { uid: item.uid })} />}
      ListEmptyComponent={<Status loading={search.loading} error={search.error}
        retry={() => setAttempt(attempt + 1)} empty="No users found." />} /> :
      <MediaGrid page={page} empty="No posts to explore yet." onOpen={item => navigation.navigate("Item", { item })}
        footer={<Button label="Find people" icon="person-add-outline" onPress={() => navigation.navigate("People", { title: "Suggested people" })} secondary />} />}
  </View>;
}

export function Reels({ navigation }) {
  const page = usePage("/api/reels/feed?limit=10");
  const { remove } = page;
  const focused = useIsFocused();
  const [height, setHeight] = useState(0);
  const [active, setActive] = useState(null);
  const onViewableItemsChanged = useRef(({ viewableItems }) => setActive(viewableItems[0]?.item._id || null)).current;
  useRevision("Reels", page.refresh);
  useSocketEvent("reel-deleted", useCallback(event => remove(event.reelId), [remove]));
  return <View style={styles.fill} onLayout={event => setHeight(event.nativeEvent.layout.height)}>
    {height > 0 && <FlatList data={page.items} keyExtractor={itemKey} pagingEnabled showsVerticalScrollIndicator={false}
      getItemLayout={(_, index) => ({ index, length: height, offset: height * index })}
      windowSize={3} initialNumToRender={2} viewabilityConfig={viewabilityConfig} onViewableItemsChanged={onViewableItemsChanged}
      onEndReachedThreshold={0.7} onEndReached={() => { if (!page.error) page.more(); }}
      onRefresh={page.refresh} refreshing={page.phase === "refresh"}
      renderItem={({ item }) => <ItemCard item={item} navigation={navigation} reelHeight={height}
        active={focused && active === item._id} onDelete={page.remove} />}
      ListFooterComponent={<PageFooter page={page} empty="No reels yet." />} />}
  </View>;
}

export function Notifications({ navigation }) {
  const c = useColors();
  const focused = useIsFocused();
  const { syncUnread } = useSession();
  const page = usePage("/api/notifications?limit=20");
  const { refresh } = page;
  const shown = useRef(false);
  const markRead = useCallback(() => request("/api/notifications/mark-read", { method: "PUT" }).then(syncUnread).catch(() => {}), [syncUnread]);
  useFocusEffect(useCallback(() => {
    if (shown.current) refresh();
    shown.current = true;
    markRead();
  }, [markRead, refresh]));
  useSocketEvent("notification", useCallback(() => {
    if (focused) { refresh(); markRead(); }
  }, [focused, markRead, refresh]));
  return <FlatList data={page.items} keyExtractor={itemKey} contentContainerStyle={[styles.content, { paddingTop: 28, paddingBottom: 76 }]}
    onEndReachedThreshold={0.4} onEndReached={() => { if (!page.error) page.more(); }}
    onRefresh={() => { page.refresh(); markRead(); }} refreshing={page.phase === "refresh"}
    ListHeaderComponent={<Text accessibilityRole="header" style={[styles.title, { color: c.text, fontSize: 20 }]}>Notifications</Text>}
    ListFooterComponent={<PageFooter page={page} empty="No notifications yet." />}
    renderItem={({ item }) => <Pressable accessibilityRole="button"
      onPress={() => navigation.navigate("Profile", { uid: item.fromUid })}
      style={[styles.row, { padding: 10, borderRadius: 12, backgroundColor: item.read ? c.card : c.soft }]}>
      <Avatar url={item.fromPhotoURL} name={item.fromUsername} />
      <View style={styles.fill}>
        <Text style={[styles.body, { color: c.text }]}>
          <Text style={{ fontWeight: "700" }}>{item.fromUsername}</Text>
          {item.type === "follow" ? " started following you." : item.type === "comment" ? ` commented: ${item.commentText || ""}` : " liked your post."}
        </Text>
        <Text style={[styles.small, { color: c.muted }]}>{timeAgo(item.createdAt)}</Text>
      </View>
      {!!item.postImageURL && <Image source={{ uri: item.postImageURL }} style={{ width: 38, height: 38, borderRadius: 5 }} />}
    </Pressable>} />;
}
