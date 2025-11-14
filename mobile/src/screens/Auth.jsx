import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, updateProfile } from "firebase/auth";
import { useState } from "react";
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { auth, googleConfigured, googleUnavailableReason, signInWithGoogle } from "../api";
import { Brand, Field, Icon, Status } from "../components/ui";
import { styles, Text, ThemeContext } from "../theme";

const authColors = {
  background: "#0a0a0f", card: "#ffffff0f", text: "#faf7fb", muted: "#cdc2d2",
  line: "#ffffff1a", soft: "#ffffff12", accent: "#f6bfd8", onAccent: "#fff", danger: "#ff97ac",
};
const formStyle = { minHeight: 52, borderRadius: 8 };

function AuthLink({ children, onPress, disabled }) {
  return <Pressable accessibilityRole="button" hitSlop={8} onPress={onPress} disabled={disabled}>
    <Text style={{ color: authColors.accent, fontSize: 12, fontWeight: "700" }}>{children}</Text>
  </Pressable>;
}

function AuthButton({ label, onPress, disabled, google }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: Boolean(disabled) }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [google ? styles.row : styles.between, formStyle, {
      backgroundColor: google ? authColors.soft : "#b63c76",
      borderWidth: google ? 1 : 0, borderColor: authColors.line,
      justifyContent: google ? "center" : "space-between", paddingHorizontal: 18,
      opacity: disabled || pressed ? 0.62 : 1,
    }]}>
    {google && <Icon name="logo-google" size={19} color="#faf7fb" />}
    <Text style={{ fontSize: 14, fontWeight: "700", color: authColors.text, flexShrink: 1 }}>{label}</Text>
    {!google && <View style={{ transform: [{ rotate: "45deg" }] }}><Icon name="arrow-up-outline" size={20} color="#fff" /></View>}
  </Pressable>;
}

export default function Auth({ onRegister, onRegistrationEnd }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const signup = mode === "signup";
  const reset = mode === "reset";

  function changeMode(next) {
    setMode(next);
    setError("");
    setMessage("");
  }

  async function submit(google = false) {
    setBusy(true);
    setError("");
    setMessage("");
    if (signup && !google) onRegister({ username: username.trim(), displayName: displayName.trim() || username.trim() });
    try {
      if (google) {
        await signInWithGoogle();
      }
      else if (reset) {
        await sendPasswordResetEmail(auth, email.trim());
        setMessage("Check your email for a link to reset your password.");
      } else if (signup) {
        const { user } = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(user, { displayName: displayName.trim() || username.trim() });
      } else await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setError(err.code === "auth/invalid-credential" ? "That email and password did not match." :
        err.message.replace(/^Firebase: /, "").replace(/\s*\(auth\/[^)]+\)\.?$/, ""));
    } finally {
      if (signup && !google) onRegistrationEnd();
      setBusy(false);
    }
  }

  return <ThemeContext.Provider value={authColors}>
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Image source={require("../../assets/auth-background.png")} resizeMode="stretch" accessible={false}
        style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%" }} />
      <ScrollView style={styles.fill} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 18, paddingVertical: 24, gap: 24 }}>
        <View style={{ alignItems: "center" }}><Brand width={110} /></View>
        <View style={{ flexGrow: 1, justifyContent: "center" }}>
          <View style={{ alignSelf: "center", width: "100%", maxWidth: 420, paddingHorizontal: 24, paddingVertical: 30,
            borderRadius: 28, borderWidth: 1, borderColor: authColors.line, backgroundColor: "#ffffff0a", gap: 20 }}>
            <View style={{ gap: 9 }}>
              <Text accessibilityRole="header" style={[styles.heading, { color: authColors.text, fontSize: 28 }]}>
                {reset ? "Let's get you back in." : signup ? "Your story starts here." : "Good to see you."}
              </Text>
              <Text style={[styles.body, { color: authColors.muted }]}>
                {reset ? "A fresh password, and you're back to your people." : signup ? "Make a little space for your world." : "Sign in and catch up with your world."}
              </Text>
            </View>
            {!!error && <Status error={error} />}
            {message ? <>
              <Text accessibilityLiveRegion="polite" style={[styles.body, { color: authColors.text }]}>{message}</Text>
              <AuthButton label="Back to sign in" onPress={() => changeMode("login")} />
            </> : <>
              {!reset && <>
                <AuthButton google label="Continue with Google" onPress={() => submit(true)} disabled={busy || !googleConfigured} />
                {!!googleUnavailableReason && <Text style={{ color: authColors.muted, fontSize: 12 }}>{googleUnavailableReason}</Text>}
                <View style={[styles.row, { gap: 14 }]}>
                  <View style={[styles.fill, { height: 1, backgroundColor: "#ffffff30" }]} />
                  <Text style={{ color: authColors.muted, fontSize: 11 }}>or with email</Text>
                  <View style={[styles.fill, { height: 1, backgroundColor: "#ffffff30" }]} />
                </View>
              </>}
              {signup && <>
                <Field label="Your name" placeholder="Alex Morgan" style={formStyle} value={displayName} onChangeText={setDisplayName} editable={!busy} maxLength={80} />
                <Field label="Username" placeholder="alexmorgan" style={formStyle} value={username} onChangeText={setUsername}
                  editable={!busy} maxLength={28} autoCapitalize="none" autoCorrect={false} />
              </>}
              <Field label="Email address" placeholder="you@example.com" style={formStyle} value={email} onChangeText={setEmail}
                editable={!busy} autoCapitalize="none" autoComplete="email" keyboardType="email-address" autoCorrect={false} />
              {!reset && <Field label="Password" placeholder={signup ? "At least 6 characters" : "Enter your password"} style={formStyle}
                labelAction={!signup && <AuthLink onPress={() => changeMode("reset")} disabled={busy}>Forgot password?</AuthLink>}
                value={password} onChangeText={setPassword} editable={!busy} secureTextEntry
                autoCapitalize="none" autoComplete={signup ? "new-password" : "current-password"} />}
              <AuthButton label={busy ? "One moment…" : reset ? "Send reset link" : signup ? "Create account" : "Sign in"}
                onPress={() => submit()} disabled={busy || !email.trim() || (!reset && !password) || (signup && !username.trim())} />
              <View style={[styles.row, { justifyContent: "center", gap: 5, flexWrap: "wrap", paddingTop: 5 }]}>
                {!reset && <Text style={{ color: authColors.muted, fontSize: 12 }}>{signup ? "Already have an account?" : "Not part of the story yet?"}</Text>}
                <AuthLink disabled={busy} onPress={() => changeMode(mode === "login" ? "signup" : "login")}>
                  {reset ? "Back to sign in" : signup ? "Sign in" : "Create an account"}
                </AuthLink>
              </View>
            </>}
          </View>
        </View>
        <View style={[styles.between, { width: "100%", maxWidth: 420, alignSelf: "center", paddingTop: 24,
          borderTopWidth: 1, borderColor: "#ffffff25" }]}>
          <Text style={{ fontSize: 10, color: authColors.muted }}>© 2026 Snapgram</Text>
          <Text style={{ fontSize: 10, color: authColors.muted }}>Made by Adheesh Negi</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </ThemeContext.Provider>;
}
