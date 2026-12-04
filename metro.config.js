const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Packages that must not be bundled for web, each swapped for a small stand-in
// in web-stubs/ (the reason is in that file's own comment):
// - react-native-pager-view is native-only and Metro can't bundle it for web at
//   all, regardless of which bundle pass (client, or Expo Router's static-render
//   pass) asks for it, so this is the resolver-level guarantee.
// - react-native-gesture-handler, react-native-reanimated and
//   react-native-draggable-flatlist only serve phone gestures but weigh over a
//   megabyte in the web bundle that every visitor downloads.
const WEB_STUBS = {
  'react-native-pager-view': 'web-stubs/react-native-pager-view.js',
  'react-native-gesture-handler': 'web-stubs/react-native-gesture-handler.js',
  'react-native-reanimated': 'web-stubs/react-native-reanimated.js',
  'react-native-draggable-flatlist': 'web-stubs/react-native-draggable-flatlist.js',
};

const { resolveRequest: defaultResolveRequest } = config.resolver;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && WEB_STUBS[moduleName]) {
    return { type: 'sourceFile', filePath: path.resolve(__dirname, WEB_STUBS[moduleName]) };
  }
  return defaultResolveRequest
    ? defaultResolveRequest(context, moduleName, platform)
    : context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
