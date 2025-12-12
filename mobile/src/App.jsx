import AsyncStorage from "@react-native-async-storage/async-storage";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { DarkTheme, DefaultTheme, NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { auth, createSocket, request, setupError } from "./api";
import { Avatar, Brand, Button, Icon, IconButton, Status } from "./components/ui";
import Auth from "./screens/Auth";
import { Feed, Explore, Reels, Notifications } from "./screens/Feeds";
import { Profile, People, EditProfile } from "./screens/Profile";
import { Comments, ItemDetail } from "./screens/Item";
import { Chat, Composer, Context, Story } from "./screens/Overlays";
import { SessionContext, useSession } from "./state";
import { dark, fonts, light, styles, Text, ThemeContext, useColors } from "./theme";

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const tabIcons = { Home: "home", Explore: "search", Reels: "film", Alerts: "heart" };
const bottomSheet = { presentation: "formSheet", sheetAllowedDetents: [0.75, 1], sheetGrabberVisible: true, sheetCornerRadius: 20 };

export default function App() {
  const [fontsLoaded, fontError] = useFonts(fonts);
  const [preference, setPreference] = useState(null);
  const [user, setUser] = useState(undefined);
  const [registering, setRegistering] = useState(false);
  const registration = useRef(null);
  const isDark = preference === "dark";
  const colors = isDark ? dark : light;

  useEffect(() => { AsyncStorage.getItem("snapgram.theme").then(setPreference).catch(() => {}); }, []);
  useEffect(() => auth ? onAuthStateChanged(auth, next => {
    if (!next) registration.current = null;
    setUser(next);
  }) : undefined, []);

  function toggleTheme() {
    const value = isDark ? "light" : "dark";
    setPreference(value);
    AsyncStorage.setItem("snapgram.theme", value).catch(() => {});
  }

  if (!fontsLoaded && !fontError) return <View style={[styles.fill, { backgroundColor: "#0a0a0f" }]} />;

  if (setupError || user === undefined || !user || registering) {
    return <SafeAreaProvider><ThemeContext.Provider value={colors}>
      <SafeAreaView style={[styles.fill, { backgroundColor: "#0a0a0f" }]}>
        <StatusBar style="light" />
        {setupError ? <Status error={setupError} /> : user === undefined ? <Status loading /> :
          <Auth onRegister={fields => { registration.current = fields; setRegistering(true); }}
            onRegistrationEnd={() => {
              if (!auth.currentUser) registration.current = null;
              setRegistering(false);
            }} />}
      </SafeAreaView>
    </ThemeContext.Provider></SafeAreaProvider>;
  }

  return <SafeAreaProvider><ThemeContext.Provider value={colors}>
    <StatusBar style={isDark ? "light" : "dark"} />
    <SignedIn key={user.uid} user={user} registration={registration} toggleTheme={toggleTheme} isDark={isDark} />
  </ThemeContext.Provider></SafeAreaProvider>;
}

function SignedIn({ user, registration, toggleTheme, isDark }) {
  const c = useColors();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [unread, setUnread] = useState(0);
  const [revisions, setRevisions] = useState({ Home: 0, Reels: 0 });
  const [socket] = useState(() => createSocket(user));

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    request("/api/users/me", { signal }).catch(err => {
      if (err.status !== 404 || signal.aborted) throw err;
      return request("/api/users/me", {
        method: "POST", signal,
        body: {
          username: user.email?.split("@")[0] || user.uid.slice(0, 8),
          displayName: user.displayName || "",
          photoURL: user.photoURL || "",
          ...registration.current,
        },
      });
    }).then(data => {
      if (!signal.aborted) {
        registration.current = null;
        setProfile(data);
      }
    }).catch(err => { if (!signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [user, attempt, registration]);

  const syncUnread = useCallback(() => request("/api/notifications/unread-count")
    .then(data => setUnread(data.count)).catch(() => {}), []);

  useEffect(() => {
    if (!profile?.uid) return;
    socket.on("connect", syncUnread);
    socket.on("notification", syncUnread);
    socket.connect();
    syncUnread();
    return () => {
      socket.off("connect", syncUnread);
      socket.off("notification", syncUnread);
      socket.disconnect();
    };
  }, [profile?.uid, socket, syncUnread]);

  const refreshTab = useCallback(name => setRevisions(values => ({ ...values, [name]: values[name] + 1 })), []);
  const session = useMemo(() => ({ user: { uid: profile?.uid, email: user.email, displayName: user.displayName }, profile, setProfile, socket, unread, syncUnread, refreshTab, revisions, toggleTheme, isDark }),
    [user, profile, socket, unread, syncUnread, refreshTab, revisions, toggleTheme, isDark]);
  const base = isDark ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...base, colors: { ...base.colors, primary: c.accent, background: c.background, card: c.card, text: c.text, border: c.line, notification: c.danger },
    fonts: {
      regular: { fontFamily: "Manrope", fontWeight: "normal" },
      medium: { fontFamily: "ManropeSemibold", fontWeight: "normal" },
      bold: { fontFamily: "ManropeBold", fontWeight: "normal" },
      heavy: { fontFamily: "ManropeExtraBold", fontWeight: "normal" },
    },
  };

  if (!profile) return <SafeAreaView style={[styles.fill, { backgroundColor: c.background, justifyContent: "center" }]}>
    <Status loading={!error} error={error} retry={() => { setError(""); setAttempt(attempt + 1); }} />
    {!!error && <View style={{ paddingHorizontal: 24 }}><Button label="Sign out" secondary onPress={() => signOut(auth).catch(err => setError(err.message))} /></View>}
  </SafeAreaView>;

  return <SessionContext.Provider value={session}>
    <NavigationContainer theme={navigationTheme} linking={{
      prefixes: ["snapgram://"], config: { screens: { Tabs: { screens: { Home: "", Explore: "explore", Reels: "reels", Alerts: "notifications", You: "profile" } }, Profile: "profile/:uid" } },
    }}>
      <Stack.Navigator screenOptions={{ headerBackButtonDisplayMode: "minimal", headerShadowVisible: false }}>
        <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
        <Stack.Screen name="Profile" component={Profile} />
        <Stack.Screen name="People" component={People} options={({ route }) => ({ title: route.params.title })} />
        <Stack.Screen name="Item" component={ItemDetail} options={({ route, navigation }) => ({
          title: route.params.item.videoURL ? "Reel" : "Post",
          headerRight: () => <IconButton name="chatbubbles-outline" label="Ask Snap AI about this post"
            onPress={() => navigation.navigate("Chat", { item: route.params.item })} />,
        })} />
        <Stack.Group screenOptions={{ presentation: "modal" }}>
          <Stack.Screen name="Create" component={Composer} options={{ title: "Create" }} />
          <Stack.Screen name="Comments" component={Comments} options={bottomSheet} />
          <Stack.Screen name="Story" component={Story} options={{ title: "Story" }} />
          <Stack.Screen name="EditProfile" component={EditProfile} options={{ title: "Edit profile" }} />
          <Stack.Screen name="Context" component={Context} options={{ title: "Explain Context" }} />
          <Stack.Screen name="Chat" component={Chat} options={{ ...bottomSheet, title: "Snap AI" }} />
        </Stack.Group>
      </Stack.Navigator>
    </NavigationContainer>
  </SessionContext.Provider>;
}

function MobileHeader({ navigation, reels }) {
  const { isDark, toggleTheme } = useSession();
  const c = useColors();
  return <SafeAreaView edges={["top", "left", "right"]} style={{ backgroundColor: c.card, borderBottomWidth: 1, borderColor: c.line }}>
    <View style={[styles.between, { height: 60, paddingHorizontal: 18 }]}>
      <Brand width={96} />
      <View style={[styles.row, { gap: 0 }]}>
        <IconButton name="sparkles-outline" label="Explain Context" onPress={() => navigation.navigate("Context")} />
        {reels && <IconButton name="film-outline" label="New Reel" onPress={() => navigation.navigate("Create", { kind: "reel" })} />}
        <IconButton name={isDark ? "sunny-outline" : "moon-outline"} label={isDark ? "Use light mode" : "Use dark mode"} onPress={toggleTheme} />
        <IconButton name="log-out-outline" label="Log out" onPress={() => signOut(auth).catch(error => Alert.alert("Could not sign out", error.message))} />
      </View>
    </View>
  </SafeAreaView>;
}

function BottomBar({ state, navigation }) {
  const { unread, profile } = useSession();
  const c = useColors();
  const [home, explore, reels, alerts, you] = state.routes;
  return <SafeAreaView edges={["bottom", "left", "right"]} style={{ backgroundColor: c.card, borderTopWidth: 1, borderColor: c.line }}>
    <View style={[styles.between, { paddingVertical: 8, paddingHorizontal: 14, gap: 0 }]}>
      {[home, explore, reels, { key: "Create", name: "Create" }, alerts, you].map(route => {
        const selected = state.routes[state.index].key === route.key;
        const label = route.name === "Alerts" ? "Notifications" : route.name === "You" ? "Profile" : route.name;
        const name = tabIcons[route.name];
        return <Pressable key={route.key} accessibilityRole="button" accessibilityLabel={label}
          accessibilityState={{ selected }} onPress={() => {
            if (route.name === "Create") { navigation.navigate("Create", { kind: "post" }); return; }
            const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
            if (!selected && !event.defaultPrevented) navigation.navigate(route.name);
          }} style={({ pressed }) => ({ width: 44, height: 44, alignItems: "center", justifyContent: "center",
            borderRadius: 8, backgroundColor: selected || pressed ? c.soft : c.card })}>
          {route.name === "You" ? <Avatar url={profile.photoURL} name={profile.username} size={26} /> :
            <Icon name={route.name === "Create" ? "add-outline" : selected || name === "search" ? name : `${name}-outline`}
              color={selected ? c.accent : c.muted} size={24} />}
          {route.name === "Alerts" && unread > 0 && <Text style={{ position: "absolute", right: 0, top: 1, borderRadius: 9,
            backgroundColor: c.danger, color: "#fff", textAlign: "center", fontSize: 10, minWidth: 17, paddingHorizontal: 3, fontWeight: "800" }}>
            {unread > 9 ? "9+" : unread}
          </Text>}
        </Pressable>;
      })}
    </View>
  </SafeAreaView>;
}

function Tabs({ navigation }) {
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  return <View style={styles.fill}>
    <Tab.Navigator tabBar={props => <BottomBar {...props} />} screenOptions={{
      header: ({ navigation: tabs, route }) => <MobileHeader navigation={tabs} reels={route.name === "Reels"} />,
    }}>
      <Tab.Screen name="Home" component={Feed} />
      <Tab.Screen name="Explore" component={Explore} />
      <Tab.Screen name="Reels" component={Reels} />
      <Tab.Screen name="Alerts" component={Notifications} />
      <Tab.Screen name="You" component={Profile} />
    </Tab.Navigator>
    <IconButton name="sparkles" label="Ask Snap AI" onPress={() => navigation.navigate("Chat")} color={c.onAccent}
      style={{ position: "absolute", bottom: bottom + 76, right: 18, width: 48, height: 48, borderRadius: 24,
        backgroundColor: c.accent, boxShadow: "0 5px 20px #14234620" }} />
  </View>;
}
