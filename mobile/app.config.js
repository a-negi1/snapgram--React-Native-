const googleServices = require("./google-services.json");
const { withAppBuildGradle } = require("expo/config-plugins");
const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
const iosUrlScheme = iosClientId && `com.googleusercontent.apps.${iosClientId.replace(/\.apps\.googleusercontent\.com$/, "")}`;
const localHttp = process.env.EXPO_PUBLIC_API_URL?.startsWith("http://");
const androidPackage = googleServices.client?.[0]?.client_info?.android_client_info?.package_name;
const androidGoogleClientConfigured = googleServices.client?.some(client =>
  client.client_info?.android_client_info?.package_name === androidPackage &&
  client.oauth_client?.some(oauth => oauth.client_type === 1 && oauth.android_info?.package_name === androidPackage)
);

if (!androidPackage) throw new Error("google-services.json has no Android package name.");

function withUserDebugKeystore(config) {
  return withAppBuildGradle(config, nativeConfig => {
    const original = "storeFile file('debug.keystore')";
    if (!nativeConfig.modResults.contents.includes(original)) {
      throw new Error("Could not configure Android debug signing key.");
    }
    nativeConfig.modResults.contents = nativeConfig.modResults.contents.replace(original,
      "def userDebugKeystore = file(System.getProperty('user.home') + '/.android/debug.keystore')\n" +
      "            storeFile(userDebugKeystore.exists() ? userDebugKeystore : file('debug.keystore'))");
    return nativeConfig;
  });
}

module.exports = {
  expo: {
    name: "Snapgram",
    slug: "snapgram",
    version: "1.0.0",
    scheme: "snapgram",
    orientation: "portrait",
    userInterfaceStyle: "automatic",
    extra: { androidGoogleClientConfigured },
    ios: {
      bundleIdentifier: "com.snapgram.mobile",
      ...(localHttp && { infoPlist: { NSAppTransportSecurity: { NSAllowsLocalNetworking: true } } }),
    },
    android: { package: androidPackage, googleServicesFile: "./google-services.json" },
    plugins: [
      withUserDebugKeystore,
      "expo-video",
      "expo-status-bar",
      ["expo-image-picker", {
        photosPermission: "Allow Snapgram to choose photos and videos from your library.",
        cameraPermission: false,
        microphonePermission: false
      }],
      ...(localHttp ? [["expo-build-properties", { android: { usesCleartextTraffic: true } }]] : []),
      ...(webClientId && iosUrlScheme ? [["@react-native-google-signin/google-signin", { iosUrlScheme }]] : [])
    ]
  }
};
