// Stub for react-native-gesture-handler on web.
//
// The app only uses it for the edge-swipe between tabs and the filter-chip
// drag, both phone-only, plus the root wrapper view. The real package (and the
// reanimated it needs) is a large chunk of JavaScript that the web build never
// runs, so web gets this tiny stand-in instead — see metro.config.js.
const React = require('react');
const { View } = require('react-native');

function GestureHandlerRootView(props) {
  return React.createElement(View, props);
}

// Chainable no-op builders, so any code that constructs a gesture still runs.
const chain = () => new Proxy(() => chain(), { get: () => chain, apply: () => chain() });
const Gesture = new Proxy({}, { get: () => chain });

function GestureDetector({ children }) {
  return children;
}

module.exports = { GestureHandlerRootView, Gesture, GestureDetector, gestureHandlerRootHOC: (c) => c };
