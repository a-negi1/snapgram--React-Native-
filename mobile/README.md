# Snapgram mobile setup

Start with the [root README](../README.md) to install dependencies, configure the API, and choose an API URL for your device.

## Configure the app

Register an Android app in your Firebase project, enable Email/Password in Firebase Authentication, and put its `google-services.json` in this directory. Expo reads the Android package name from that file.

Copy [`.env.example`](.env.example) to `.env.local` in this directory. Use Firebase settings from the same project as the Android app.

| Setting | Where to find it |
| --- | --- |
| `EXPO_PUBLIC_API_URL` | The [API origin](../README.md#run-the-mobile-app) reachable from your device. |
| `EXPO_PUBLIC_FIREBASE_API_KEY`, `EXPO_PUBLIC_FIREBASE_APP_ID` | The Android client's API key and Firebase app ID in `google-services.json`. |
| `EXPO_PUBLIC_FIREBASE_PROJECT_ID`, `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET`, `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | The Firebase project ID, storage bucket, and project number in `google-services.json`. |
| `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN` | The Firebase Auth domain, typically `<project-id>.firebaseapp.com`. |
| `EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME`, `EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET` | Cloudinary cloud name and unsigned upload preset for the app. |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | OAuth client IDs for the optional Google sign-in setup below. |

Restart Expo after changing `.env.local`.

## Development builds

Run commands from the repository root.

| Task | Command |
| --- | --- |
| Start Expo | `npm start` |
| Build and run on Android with Android Studio | `npm run android` |
| Build and run on iOS with Xcode on macOS | `npm run ios` |
| Export Android and iOS JavaScript bundles | `npm run bundle --prefix mobile` |

## Google sign-in

Email sign-in, registration, and password reset work in Expo Go. Use a native Snapgram build for Google sign-in.

1. Enable Google in Firebase Authentication. Set `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` to the Web OAuth client ID for the same Firebase project.
2. On Android, register the signing certificate's SHA-1 and SHA-256 fingerprints with the Firebase Android app that matches your package name. Download the updated `google-services.json` into `mobile/` after registering the certificate.
3. On iOS, register an iOS OAuth client for the bundle ID `com.snapgram.mobile`. Set `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` to that client ID.
4. Rebuild with `npm run android` or `npm run ios` after changing native Google settings.

Local Android builds use the debug keystore at `~/.android/debug.keystore` when available and otherwise use the generated debug keystore. Use the fingerprint of the certificate that signed the build you are testing. [Expo Google authentication guide](https://docs.expo.dev/guides/google-authentication/)

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| The app cannot reach the API | Open the configured API origin from the emulator or device. For a phone using a local server, use your computer's LAN address and connect both devices to the same network. |
| The API rejects a valid Firebase sign-in | Make sure the app's project ID matches `FIREBASE_PROJECT_ID` or `FIREBASE_MOBILE_PROJECT_ID` on the API. |
| Media uploads fail | Check the Cloudinary cloud name and confirm the upload preset is enabled for unsigned uploads. |
