import Constants from "expo-constants";

export function isExpoGo() {
  return Constants.executionEnvironment === "storeClient";
}
