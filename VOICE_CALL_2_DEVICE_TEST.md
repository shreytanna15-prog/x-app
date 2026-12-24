# Voice Call Testing with 2 Devices - Complete Guide

## What Was Fixed (After Deep Research)

Fixed 3 critical issues that caused crashes:
1. ✅ **Added Room Error Handlers** - Connection errors now show messages instead of crashing
2. ✅ **Fixed Audio Resource Leaks** - Audio session properly cleaned up on all error paths
3. ✅ **Added Missing Null Checks** - Safe disconnect even when native modules fail

---

## Part 1: Build the App (One Time Setup)

### Option A: Fastest Testing with USB Cable (Recommended)

```powershell
# Prerequisites:
# - Android Studio installed
# - USB cable connected
# - USB debugging enabled on phone

# Build and run on connected device:
npx expo run:android

# This will:
# - Compile the app with LiveKit native modules
# - Install on your phone
# - Open the app automatically
```

### Option B: Preview Build with EAS (Best for Multiple Testers)

```powershell
# Build APK for both test devices:
npx eas-cli build --platform android --profile preview

# Download the APK link from terminal
# Install on both test devices (Device A & Device B):
# adb install -r your-app.apk

# Or scan QR code on each phone to download and install
```

### Option C: Development Build with Logs (For Debugging)

```powershell
npx eas-cli build --platform android --profile development

# Same as preview but with full debugging support
# Takes longer to build but shows detailed error logs
```

---

## Part 2: Setup 2 Test Devices

### Device A (User 1):
1. Install the app
2. Create account or login
3. Note User 1's username/ID
4. Ensure WiFi is connected
5. **Grant Microphone Permission** when prompted

### Device B (User B):
1. Install the app on second device
2. Create a different account (or use test account)
3. Note User 2's username/ID
4. Ensure WiFi is connected
5. **Grant Microphone Permission** when prompted

---

## Part 3: Testing Voice Call Features

### ✅ Test 1: Initiate Call (Device A → Device B)

**Steps on Device A:**
1. Open app and navigate to **Messages** or **Contacts**
2. Find User B
3. Tap the phone/call icon
4. Wait for status to show "Calling..."

**Expected on Device B:**
- ✓ Receives incoming call notification popup
- ✓ Shows User A's name and avatar
- ✓ Shows "Answer" and "Decline" buttons
- ✓ Call rings/vibrates

**Check Logs:**
```
[useVoiceCall] Realtime update: { new: { status: 'ringing', ... } }
[useLiveKitVoice] Fetching token for room: <call-id>, user: <user-id>
```

### ✅ Test 2: Answer Call (Device B)

**Steps on Device B:**
1. Tap "Answer" button on incoming call notification

**Expected:**
- ✓ Call screen opens on Device B
- ✓ Status changes to "Connected" with duration timer
- ✓ Device A sees call status change to active
- ✓ Microphone enables (or ask to enable)

**Check Logs:**
```
[useLiveKitVoice] Fetching token for room: ...
[useLiveKitVoice] Room connected successfully
RoomEvent.Connected triggered
```

### ✅ Test 3: Audio Two-Way (Both Devices)

**On Device A:**
1. After Device B answers, speak into microphone
2. Listen for Device B's voice

**On Device B:**
1. After answering, speak into microphone
2. Listen for Device A's voice

**Expected:**
- ✓ Both users hear each other clearly
- ✓ No one-way audio
- ✓ No lag/delay
- ✓ No echo or feedback

**If No Audio:**
- Check: Is microphone permission granted? (Settings → Apps → Pulse → Permissions)
- Check: Is phone speaker volume up? (Press volume button)
- Check: Is microphone muted? (Check "Mute" button on call screen)
- Check: Both on same WiFi network

### ✅ Test 4: Mute/Unmute

**On Device A (While in call):**
1. Tap "Mute" button
2. Device B speaks - should NOT hear Device A
3. Tap "Unmute" button
4. Device B speaks - SHOULD hear Device A again

**Expected:**
- ✓ Mute button shows "Mic Off" icon and disabled state
- ✓ Unmute button shows "Mic" icon and enabled state
- ✓ Mute state visible on screen
- ✓ Other person cannot hear you when muted

### ✅ Test 5: Speaker/Audio Route

**On Device A (While in call):**
1. Tap "Speaker" button
2. Select different audio output (Speaker, Earpiece, Bluetooth, etc.)

**Expected:**
- ✓ Audio route picker appears (native Android dialog)
- ✓ Can select different output
- ✓ Audio output switches correctly
- ✓ Still hear the other person

### ✅ Test 6: End Call (Caller)

**On Device A:**
1. Tap "End" button

**Expected on Device A:**
- ✓ Call screen closes
- ✓ Returns to previous screen (Messages/Contacts)
- ✓ Duration shows final call time
- ✓ Screen shows "Call Ended"

**Expected on Device B:**
- ✓ Call ends automatically
- ✓ Audio stops immediately
- ✓ Status changes to "Call Ended"
- ✓ Can see call duration
- ✓ Back button navigates to previous screen

**Check Logs:**
```
[useVoiceCall] Realtime update: { new: { status: 'ended' ... } }
[useLiveKitVoice] Disconnecting from room
RoomEvent.Disconnected triggered
```

### ✅ Test 7: Decline Incoming Call

**On Device B (New incoming call from Device A):**
1. Tap "Decline" button

**Expected on Device B:**
- ✓ Call is rejected
- ✓ Screen closes
- ✓ No audio connection

**Expected on Device A:**
- ✓ Call status changes to "declined"
- ✓ Screen shows "Call Ended"
- ✓ Can see that call was declined in UI

### ✅ Test 8: Call Timeout / No Answer

**On Device A:**
1. Initiate call to Device B
2. Do NOT answer on Device B
3. Wait 30 seconds

**Expected:**
- ✓ Call remains "Calling..." or times out gracefully
- ✓ No crash
- ✓ Can end the call from Device A

### ✅ Test 9: Multiple Consecutive Calls

**Sequence:**
1. Device A calls Device B → Call 1 (Answer → End)
2. Device B calls Device A → Call 2 (Answer → End)
3. Device A calls Device B → Call 3 (Answer → End)

**Expected:**
- ✓ Each call connects independently
- ✓ Audio quality consistent
- ✓ No crashes between calls
- ✓ Resources properly cleaned up

### ✅ Test 10: Call During Poor Network

**Setup:**
1. Both on WiFi, start a call
2. Move one device to weak WiFi signal area
3. Watch connection quality

**Expected:**
- ✓ Audio may degrade but doesn't crash
- ✓ See "Connection interrupted" message (if enabled)
- ✓ When back to good signal, audio recovers
- ✓ No crash due to network issues

---

## Part 4: Error Scenarios to Test

### Scenario A: Permission Denied on Android
1. Start call
2. Deny microphone permission when prompted
3. Expected: See error "Microphone permission denied"

### Scenario B: No Internet Connection
1. Turn off WiFi on both devices
2. Try to start call
3. Expected: See clear error message, app doesn't crash

### Scenario C: App in Background
1. Start call on Device A
2. Go to Home and lock Device B's screen
3. Device B should still receive call notification
4. Expected: Notification appears even when app in background

### Scenario D: Force Quit During Call
1. Start active call
2. Pull down notification and "Force Quit" app on Device B
3. Expected: Call stops cleanly, logs show disconnect

---

## Part 5: Verification Checklist

Before marking voice calls as "working":

- [ ] **Audio Quality**: Both users hear each other clearly (no distortion)
- [ ] **No Crashes**: App never crashes during any test
- [ ] **Error Handling**: Errors show user-friendly messages
- [ ] **Permissions**: Microphone permission flow works
- [ ] **Incoming Calls**: Notifications appear on called device
- [ ] **Accept/Decline**: Both work correctly
- [ ] **End Call**: Works from both sides
- [ ] **Mute/Unmute**: State persists and other user can't hear when muted
- [ ] **Multiple Calls**: Consecutive calls don't cause issues
- [ ] **Poor Network**: Gracefully handles bad connectivity
- [ ] **Logs**: Console logs show expected LiveKit events

---

## Part 6: Troubleshooting

### Issue: App crashes when call starts

**Root causes fixed:**
1. ✅ Native module not available → Now shows clear error
2. ✅ Microphone permission missing → Now requests at runtime
3. ✅ Audio session fails → Now handles with proper error
4. ✅ Room error not caught → Now listens to room errors

**If still crashing:**
- Use development build: `npx eas-cli build --platform android --profile development`
- Check logs: `adb logcat | grep Pulse`
- Check if Supabase Edge Function is deployed for LiveKit tokens

### Issue: No audio from Device B

1. Check microphone permission on Device B
2. Check if Device B is muted (Mute button on call screen)
3. Check phone speaker volume
4. Check device isn't on silent mode (toggle side button)
5. Try switching audio output (Speaker button)

### Issue: One-way audio

1. Check both devices have microphone permission
2. Check both devices' microphones aren't muted
3. Check network quality (may need to switch to better WiFi)
4. End call and try again

### Issue: Can't hear incoming call notification

1. Check notification settings in phone Settings
2. Check app has notification permission
3. Try toggling Bluetooth off (sometimes causes issues)
4. Check device volume is up

### Issue: Connection timeout

1. Verify both devices on stable WiFi
2. Check LiveKit server is accessible
3. Verify Supabase Edge Function is deployed
4. Try switching WiFi networks

---

## Part 7: What to Report If Issues Persist

If voice calls still crash, report:

1. **Device models** (e.g., Samsung Galaxy A21, etc.)
2. **Android versions** (Settings → About phone → Android version)
3. **When crash happens**: During connect, during audio, or during disconnect
4. **Error message shown** (screenshot of error dialog)
5. **Console logs**: Run `adb logcat > crash_logs.txt` and share logs
6. **Steps to reproduce**: Exact sequence that causes crash
7. **Build type**: Development, Preview, or direct build

---

## Success Criteria

Voice call feature is **working correctly** when:

✅ Two test devices can establish a call
✅ Both users hear each other clearly
✅ No crashes occur during any operation
✅ All buttons work (Mute, Speaker, End, Decline)
✅ Errors show clear messages instead of crashing
✅ Consecutive calls work without issues
✅ App handles network issues gracefully
