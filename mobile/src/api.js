import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth, getReactNativePersistence, GoogleAuthProvider, initializeAuth, signInWithCredential } from "firebase/auth";
import { Platform } from "react-native";
import { io } from "socket.io-client";

const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

const apiUrl = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
const hasFirebase = Boolean(config.apiKey && config.projectId && config.appId);
export const setupError = !hasFirebase || !/^https?:\/\/[^/]+/i.test(apiUrl || "")
  ? "Set the Firebase values and API URL in mobile/.env.local, then restart Expo."
  : "";

export const auth = hasFirebase
  ? getApps().length
    ? getAuth(getApp())
    : initializeAuth(initializeApp(config), { persistence: getReactNativePersistence(AsyncStorage) })
  : null;

export function decodeResponse(status, body) {
  let data;
  try { data = JSON.parse(body); } catch { data = null; }
  if (status < 200 || status >= 300) {
    throw Object.assign(new Error(data?.error || `Request failed (${status}).`), { status, data });
  }
  if (data === null && status !== 204) throw new Error("The server did not return a valid response.");
  return data;
}

export async function authHeaders() {
  const token = await auth?.currentUser?.getIdToken();
  if (!token) throw new Error("Sign in to continue.");
  return { Authorization: `Bearer ${token}` };
}

export async function request(path, { method = "GET", body, signal } = {}) {
  const response = await fetch(`${apiUrl}${path}`, {
    method, signal,
    headers: { ...(await authHeaders()), ...(body !== undefined && { "Content-Type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return decodeResponse(response.status, await response.text());
}

export function endpoint(path) {
  return `${apiUrl}${path}`;
}

export function createSocket(user) {
  return io(apiUrl, {
    transports: ["websocket"],
    autoConnect: false,
    reconnectionAttempts: 10,
    auth: (callback) => {
      user.getIdToken().then(token => callback({ token }), () => callback({}));
    },
  });
}

const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
export const googleUnavailableReason = Constants.executionEnvironment === ExecutionEnvironment.StoreClient
  ? "Google sign-in requires the Snapgram app build. You can use email sign-in in Expo Go."
  : !webClientId
    ? "Google sign-in is not configured. Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID and rebuild the app."
    : Platform.OS === "android" && Constants.expoConfig?.extra?.androidGoogleClientConfigured === false
      ? "Add this app's signing SHA fingerprint in Firebase, download the updated google-services.json, and rebuild."
    : Platform.OS === "ios" && !iosClientId
      ? "Google sign-in on iOS needs EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID and a new app build."
      : "";
export const googleConfigured = !googleUnavailableReason;

export async function signInWithGoogle() {
  if (googleUnavailableReason) throw new Error(googleUnavailableReason);
  const { GoogleSignin, isSuccessResponse } = require("@react-native-google-signin/google-signin");
  GoogleSignin.configure({ webClientId, iosClientId });
  if (Platform.OS === "android") await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const result = await GoogleSignin.signIn();
  if (!isSuccessResponse(result)) return;
  if (!result.data.idToken) throw new Error("Google did not return an ID token.");
  await signInWithCredential(auth, GoogleAuthProvider.credential(result.data.idToken));
}
