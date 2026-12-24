import * as Linking from "expo-linking";
import { Platform } from "react-native";

export async function openExternalGoogleMaps(
  latitude: number,
  longitude: number,
) {
  const coords = `${latitude},${longitude}`;

  if (Platform.OS === "android") {
    const geoUrl = `geo:0,0?q=${latitude},${longitude}(Erudite)`;
    const webUrl = `https://www.google.com/maps/search/?api=1&query=${coords}`;

    if (await Linking.canOpenURL(geoUrl)) {
      await Linking.openURL(geoUrl);
      return;
    }

    await Linking.openURL(webUrl);
    return;
  }

  const googleMapsApp = `comgooglemaps://?q=${coords}&center=${coords}&zoom=16`;
  const webUrl = `https://www.google.com/maps/search/?api=1&query=${coords}`;

  if (await Linking.canOpenURL(googleMapsApp)) {
    await Linking.openURL(googleMapsApp);
    return;
  }

  await Linking.openURL(webUrl);
}
