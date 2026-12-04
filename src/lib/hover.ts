import type { PressableStateCallbackType } from 'react-native';

/**
 * What a Pressable's style callback receives on the web: react-native-web adds
 * `hovered` (the mouse is over it) next to `pressed`, but React Native's own
 * Pressable typing doesn't know about it. On phones it is simply always
 * undefined, so using it costs nothing there.
 */
export type PressableState = PressableStateCallbackType & { hovered?: boolean };
