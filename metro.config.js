const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const livekitNativeStub = path.resolve(projectRoot, "lib/livekit/native-stub.js");

const livekitStubModules = new Set([
  "@livekit/react-native-webrtc",
  "react-native-webrtc",
]);

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(projectRoot);

const defaultResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (livekitStubModules.has(moduleName) && platform !== "web") {
    return {
      filePath: livekitNativeStub,
      type: "sourceFile",
    };
  }

  const resolution = defaultResolveRequest
    ? defaultResolveRequest(context, moduleName, platform)
    : context.resolveRequest(context, moduleName, platform);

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
