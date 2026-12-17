import { Platform } from 'react-native';

/**
 * Whether Animated may run on the native driver. The web has no native animation
 * module, so asking for it there only logs a warning and falls back to JS anyway.
 */
export const USE_NATIVE_DRIVER = Platform.OS !== 'web';
