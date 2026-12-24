const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

// Load .env so Metro can decide whether real Clerk should be bundled.
try {
  require("dotenv").config({ path: path.resolve(__dirname, ".env") });
} catch {
  // dotenv is optional for Metro; Expo still injects EXPO_PUBLIC_* at runtime.
}

const projectRoot = __dirname;
const clerkExpoStub = path.resolve(projectRoot, "lib/clerk/expo-stub.js");
const clerkNativeMock = path.resolve(
  projectRoot,
  "lib/clerk/NativeClerkModule.mock.js",
);
const livekitNativeStub = path.resolve(projectRoot, "lib/livekit/native-stub.js");

const livekitStubModules = new Set([
  "@livekit/react-native-webrtc",
  "react-native-webrtc",
]);

const clerkPublishableKey =
  process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";
const skipAuth =
  process.env.EXPO_PUBLIC_SKIP_AUTH === "true" ||
  process.env.EXPO_PUBLIC_SKIP_AUTH === "1";
// Only stub the full Clerk package when auth is skipped or Clerk is not configured.
// Custom phone OTP flows work in Expo Go without the native Clerk module.
const stubClerkPackage = skipAuth || !clerkPublishableKey;

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(projectRoot);

const clerkNativeModulePattern =
  /[/\\]NativeClerkModule(\.(android|ios))?\.(js|ts|tsx)?$/;

const defaultResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (
    stubClerkPackage &&
    (moduleName === "@clerk/expo" || moduleName.startsWith("@clerk/"))
  ) {
    return {
      filePath: clerkExpoStub,
      type: "sourceFile",
    };
  }

  if (livekitStubModules.has(moduleName) && platform !== "web") {
    return {
      filePath: livekitNativeStub,
      type: "sourceFile",
    };
  }

  const isClerkNativeModuleRequest =
    moduleName.includes("NativeClerkModule") ||
    (context.originModulePath?.includes("@clerk" + path.sep + "expo") &&
      moduleName.includes("specs/NativeClerkModule"));

  if (isClerkNativeModuleRequest) {
    return {
      filePath: clerkNativeMock,
      type: "sourceFile",
    };
  }

  const resolution = defaultResolveRequest
    ? defaultResolveRequest(context, moduleName, platform)
    : context.resolveRequest(context, moduleName, platform);

  if (
    resolution?.filePath &&
    clerkNativeModulePattern.test(resolution.filePath)
  ) {
    return {
      filePath: clerkNativeMock,
      type: "sourceFile",
    };
  }

  if (
    platform !== "web" &&
    resolution?.filePath &&
    /[/\\]react-native-webrtc[/\\]/.test(resolution.filePath)
  ) {
    return {
      filePath: livekitNativeStub,
      type: "sourceFile",
    };
  }

  return resolution;
};

module.exports = config;
