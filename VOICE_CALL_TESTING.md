# Voice Call Testing Guide

## Issue: Voice Call Crashes in Expo Go

**Problem:** The app crashes when starting a voice call in Expo Go because Expo Go doesn't support native modules required by LiveKit.

**Error Message:** 
```
"Voice calls require a development build. Expo Go doesn't support the required native modules."
```

## Solution: Use Development Build

Voice calls require native module linking that isn't available in Expo Go. You must use a **Development Build** instead.

### Option 1: Build with EAS CLI (Recommended)

1. **Install EAS CLI:**
   ```bash
   npm install -g eas-cli
   ```

2. **Login to your Expo account:**
   ```bash
   eas login
   ```

3. **Build for Android:**
   ```bash
   eas build --platform android --profile development
   ```
   
   Or **Build for iOS:**
   ```bash
   eas build --platform ios --profile development
   ```

4. **Once the build completes:**
   - For Android: Download the APK and install it on your device
   - For iOS: Open the build link in your device to install via TestFlight

5. **Run the development server:**
   ```bash
   npm run start
   ```

6. **Connect to the dev server:**
   - Scan the QR code shown in terminal with your device
   - Or enter the connection URL

### Option 2: Build Locally (Faster for Development)

If you have Android Studio or Xcode installed:

**Android:**
```bash
npm run android
```
This will build and run the app directly on a connected Android device or emulator.

**iOS:**
```bash
npm run ios
```
This will build and run the app on the iOS simulator or connected device.

## Testing Voice Calls

1. **Start two devices/users**
   - Device A: User 1
   - Device B: User 2

2. **Initiate a call**
   - On Device A, find User 2 in contacts or profile
   - Tap to start a voice call
   - Device B will receive an incoming call notification

3. **Answer the call**
   - Device B taps "Accept" 
   - The call will connect and display call duration
   - Both users can now speak to each other

4. **Test features**
   - Tap "Mute" to mute/unmute your mic
   - Tap "Speaker" to switch audio output
   - Tap "End" to disconnect

## Troubleshooting

### Still getting crashes?

1. **Check build profile:**
   - Make sure you're using a **development build**, not Expo Go
   - Look for "Pulse" app name or similar - development builds are separate from Expo Go

2. **Clear cache:**
   ```bash
   npm run reset-project
   ```

3. **Check permissions:**
   - Android: Go to Settings → Apps → Pulse → Permissions → Allow "Microphone"
   - iOS: Settings → Privacy → Microphone → Allow Pulse

4. **Check internet:**
   - Ensure device has stable WiFi connection
   - Voice calls require good network connectivity

5. **Check Supabase connectivity:**
   - Open network tab in browser DevTools
   - Verify Supabase requests are successful

### No voice coming through?

1. Check microphone permission on device
2. Check speaker/audio output settings
3. Try using "Speaker" button to switch audio output
4. Verify other user's microphone is not muted

### Connection timeout?

- Check internet connection strength
- Ensure LiveKit server is accessible
- Verify Supabase Edge Function is deployed

## Environment Setup Checklist

- [ ] EAS CLI installed (`eas --version`)
- [ ] Expo account created and logged in
- [ ] Development build created (not Expo Go)
- [ ] App installed on device/simulator
- [ ] Microphone permission granted
- [ ] Internet connection available
- [ ] Supabase configured and Edge Functions deployed

## For Production

When deploying to production:
1. Build production APK/IPA with EAS
2. Submit to Google Play Store / Apple App Store
3. Test on real devices via TestFlight / Beta
4. Users will download from store (no Expo Go needed)
