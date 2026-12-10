import { Share, type View } from 'react-native';

import type { ShareCardData } from './card';

export type ShareYearImageInput = { cardRef: React.RefObject<View | null>; card: ShareCardData; message: string; dialogTitle: string };

/**
 * Shares the picture of the year together with the text (phones).
 *
 * The off-screen card is captured as a 1080×1920 PNG (react-native-view-shot)
 * and handed to the system share sheet with the text (react-native-share). Both
 * are native modules: a phone whose installed app was built without them
 * (before the next Play release) falls back to sharing only the text, so
 * nothing breaks. The web has its own version in shareImage.ts.
 *
 * Resolves true when something was shared.
 */
export async function shareYearImage(input: ShareYearImageInput): Promise<boolean> {
  try {
    const { captureRef } = await import('react-native-view-shot');
    const uri = await captureRef(input.cardRef, { format: 'png', quality: 1, result: 'tmpfile', width: 1080, height: 1920 });
    const RNShare = (await import('react-native-share')).default;
    await RNShare.open({
      url: uri.startsWith('file://') ? uri : `file://${uri}`,
      type: 'image/png',
      message: input.message,
      title: input.dialogTitle,
      failOnCancel: false,
    });
    return true;
  } catch {
    // Old build without the native modules: share the text alone.
    try {
      await Share.share({ message: input.message });
      return true;
    } catch {
      return false;
    }
  }
}
