/** @type {import('expo/config').ExpoConfig} */
module.exports = ({ config }) => ({
  ...config,

  android: {
    ...config.android,
    package: "com.erudite.app",
  },

  extra: {
    ...config.extra,
    eas: {
      ...(config.extra?.eas ?? {}),
      projectId: "46c1b931-fb8a-4338-ae5d-63525e8e6802",
    },
  },

  ios: {
    ...config.ios,
    bundleIdentifier: "com.erudite.app",
    infoPlist: {
      ...config.ios?.infoPlist,
      LSApplicationQueriesSchemes: ["comgooglemaps", "googlemaps"],
    },
  },
});
