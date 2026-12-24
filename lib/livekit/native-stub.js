/**
 * Safe no-op stubs for LiveKit / WebRTC native packages in Expo Go.
 */
const noop = async () => undefined;
const noopNull = async () => null;

const Room = function Room() {
  this.state = "disconnected";
  this.on = () => this;
  this.off = () => this;
  this.connect = noop;
  this.disconnect = noop;
  this.localParticipant = {
    setMicrophoneEnabled: noop,
    audioTrackPublications: new Map(),
  };
};

module.exports = {
  registerGlobals: () => undefined,
  AudioSession: {
    configureAudio: noop,
    startAudioSession: noop,
    stopAudioSession: noop,
    getAudioOutputs: async () => [],
    selectAudioOutput: noop,
    setAppleAudioConfiguration: noop,
  },
  AndroidAudioTypePresets: { communication: {} },
  getDefaultAppleAudioConfigurationForMode: () => ({}),
  RTCView: () => null,
  mediaDevices: {
    getUserMedia: noopNull,
  },
  RTCPeerConnection: function RTCPeerConnection() {},
  RTCSessionDescription: function RTCSessionDescription() {},
  RTCIceCandidate: function RTCIceCandidate() {},
  MediaStream: function MediaStream() {},
  MediaStreamTrack: function MediaStreamTrack() {},
  Room,
  RoomEvent: {},
  Track: { Source: { Microphone: "microphone" } },
};
