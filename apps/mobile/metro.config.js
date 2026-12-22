const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

// Content packs are shipped as JSON assets and verified by checksum before import.
config.resolver.assetExts.push('pack');
// expo-sqlite on web (used only for local previews) loads a WASM build of SQLite.
config.resolver.assetExts.push('wasm');

module.exports = withNativeWind(config, { input: './src/global.css' });
