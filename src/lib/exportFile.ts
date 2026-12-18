import { File, Paths } from 'expo-file-system';
import { Platform, Share } from 'react-native';

/** Thrown on a phone whose installed app does not have the sharing module yet (it arrives with the next app build). */
export class SharingUnavailableError extends Error {
  constructor() {
    super('Sharing is not available in this app build');
    this.name = 'SharingUnavailableError';
  }
}

// expo-sharing is a native module: an app build made before it was added cannot load it. It is
// imported on demand and any failure means "not available", so the rest of the app is unaffected.
async function loadSharing(): Promise<typeof import('expo-sharing') | null> {
  try {
    const sharing = await import('expo-sharing');
    return (await sharing.isAvailableAsync()) ? sharing : null;
  } catch {
    return null;
  }
}

/**
 * Hands a finished export to the person. On the web it is downloaded as a file;
 * on a phone it is written to the cache folder and the system share sheet opens
 * (save to Files, send to Drive, mail it, ...).
 */
export async function saveExport(name: string, mimeType: string, data: string | Uint8Array): Promise<void> {
  if (Platform.OS === 'web') {
    const blob = new Blob([data as BlobPart], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Revoked a little later so the browser has started the download.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return;
  }

  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(data);

  const sharing = await loadSharing();
  if (sharing) {
    await sharing.shareAsync(file.uri, { mimeType, dialogTitle: name, UTI: UTI[mimeType] });
    return;
  }
  // Without the module iOS can still share a file by its address; Android cannot share a file this way.
  if (Platform.OS === 'ios') {
    await Share.share({ url: file.uri });
    return;
  }
  throw new SharingUnavailableError();
}

const UTI: Record<string, string> = {
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'org.openxmlformats.spreadsheetml.sheet',
  'text/csv': 'public.comma-separated-values-text',
  'application/json': 'public.json',
};
