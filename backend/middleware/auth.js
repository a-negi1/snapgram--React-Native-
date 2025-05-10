const admin = require("firebase-admin");

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    }),
  });
}

const mobileProjectId = process.env.FIREBASE_MOBILE_PROJECT_ID;
const mobileApp = mobileProjectId
  ? admin.apps.find(app => app.name === "mobile") || admin.initializeApp({ projectId: mobileProjectId }, "mobile")
  : null;

async function verifyFirebaseIdToken(token) {
  let projectId;
  try {
    projectId = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8")).aud;
  } catch {
    throw new Error("Invalid Firebase token");
  }
  if (projectId === process.env.FIREBASE_PROJECT_ID) return admin.auth().verifyIdToken(token);
  if (mobileApp && projectId === mobileProjectId) {
    const decoded = await mobileApp.auth().verifyIdToken(token);
    return { ...decoded, uid: `${mobileProjectId}:${decoded.uid}` };
  }
  throw new Error("Firebase token belongs to an unsupported project");
}

async function authenticate(req, res, next) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing or invalid Authorization header" });
  }
  const token = header.slice(7).trim();
  try {
    const decoded = await verifyFirebaseIdToken(token);
    req.user = { uid: decoded.uid, email: decoded.email };
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

module.exports = { authenticate, verifyFirebaseIdToken };
