# Snapgram

Snapgram is a social app for Android and iOS. The Expo client lets you share photos and videos, follow people, and discover posts and reels. The Express API handles feeds, accounts, and real-time updates.

## Features

- Create photo and video posts, reels, and photo stories visible for 24 hours.
- Browse Home, Explore, and Reels. Follow profiles, like and comment on posts and reels, and save them for later.
- Sign in with email or Google and receive real-time in-app notifications.
- Generate image captions, chat with Snap AI, and use Explain Context on posts, reels, or uploaded media when AI providers are configured.

## Stack

| Area | Technology |
| --- | --- |
| Mobile | React Native, Expo SDK 58, React Navigation |
| API and real-time updates | Node.js, Express, Socket.IO |
| Data and authentication | MongoDB, Mongoose, Firebase Authentication and Firebase Admin |
| Media and AI | Cloudinary, Groq, Gemini |

## Getting started

Use Node.js 22.13 or later on the 22.x line, or 24.3 or later on the 24.x line, with npm. You'll also need a MongoDB database, a Firebase project, and a Cloudinary account.

From the repository root, install both sets of dependencies:

~~~sh
npm ci --prefix backend
npm ci --prefix mobile
~~~

### Run the API

Copy [`backend/.env.example`](backend/.env.example) to `backend/.env` and set the values for your services.

| Setting | Value |
| --- | --- |
| `MONGODB_URI` | Connection string for the database used by Snapgram. |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Firebase Admin service account details. If the private key is on a single line, use literal `\n` for its line breaks. |
| `FIREBASE_MOBILE_PROJECT_ID` | Set this when the app uses a separate Firebase project. Use the same project ID as `EXPO_PUBLIC_FIREBASE_PROJECT_ID`. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Server-side Cloudinary credentials used to remove rejected uploads. |
| `GROQ_API_KEY`, `GEMINI_API_KEY`, `GEMINI_FALLBACK_API_KEY` | Optional server-side keys for AI features. Configure Groq or Gemini to try the AI tools. |
| `PORT` | API port. Defaults to `5000`. |

Start the API:

~~~sh
npm start --prefix backend
~~~

Once the server connects to MongoDB, open `http://localhost:5000/` to check that it responds. During development, use `npm run dev --prefix backend` for automatic restarts when backend files change.

### Run the mobile app

1. Enable Email/Password in Firebase Authentication. Download your Firebase Android app's `google-services.json` into `mobile/`.
2. Copy [`mobile/.env.example`](mobile/.env.example) to `mobile/.env.local`. Fill in the Firebase app values, the Cloudinary cloud name and unsigned upload preset, and `EXPO_PUBLIC_API_URL`.
3. Set the API URL to the server's origin. Choose the address your simulator or phone can reach.

   | Where the app runs | `EXPO_PUBLIC_API_URL` |
   | --- | --- |
   | Android Studio emulator | `http://10.0.2.2:5000` |
   | iOS simulator | `http://127.0.0.1:5000` |
   | Phone on the same network | `http://YOUR_COMPUTER_LAN_IP:5000` |
   | Deployed API | Your API's HTTPS origin |

Start Expo from the repository root:

~~~sh
npm start
~~~

Use an SDK 58-compatible Expo Go client for email sign-in. Google sign-in requires a native build. The [mobile guide](mobile/README.md) covers the Firebase values, native builds, and Google setup.

Keep Firebase Admin credentials, the Cloudinary API secret, and AI provider keys in the backend environment. Values prefixed with `EXPO_PUBLIC_` are bundled into the mobile app. Local environment files and `google-services.json` are ignored by Git.

## API at a glance

| Route | Purpose |
| --- | --- |
| `GET /` | Check whether the API is responding. |
| `GET /api/users/me` | Load the signed-in user's profile. |
| `GET /api/posts/feed` | Load the home feed. |
| `GET /api/reels/feed` | Load the reels feed. |
| `GET /api/stories` | Load recent stories. |
| `GET /api/notifications` | Load in-app notifications. |
| `POST /api/posts/generate-caption` | Generate an image caption. |
| `POST /api/chatbot/chat` | Send a message to Snap AI. |
| `POST /api/context/explain` | Request an explanation for media. |

Requests to `/api` use a Firebase ID token in the `Authorization: Bearer <token>` header. The mobile app supplies the token for API requests and authenticates its Socket.IO connection.

## Project layout

| Path | Contents |
| --- | --- |
| [`mobile/src/`](mobile/src/) | App navigation, screens, Firebase sign-in, and API and media clients |
| [`mobile/assets/`](mobile/assets/) | App fonts and artwork |
| [`backend/routes/`](backend/routes/) | Express endpoints |
| [`backend/models/`](backend/models/) | Mongoose models |
| [`backend/middleware/`](backend/middleware/) | Firebase token verification |
| [`backend/services/`](backend/services/) | AI generation, provider fallback, and media context processing |
