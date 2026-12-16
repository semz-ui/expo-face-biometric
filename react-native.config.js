// iOS uses Apple Vision (modules/vision-face-detection) for face detection.
// ML Kit is only linked on Android: its iOS binaries can't run on the
// Apple Silicon Simulator.
module.exports = {
  dependencies: {
    '@react-native-ml-kit/face-detection': {
      platforms: { ios: null },
    },
  },
};
