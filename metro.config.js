// Learn more https://docs.expo.io/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Bundle the on-device face embedding model (.tflite) as an asset.
config.resolver.assetExts.push('tflite');

module.exports = config;
