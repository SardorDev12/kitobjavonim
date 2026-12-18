import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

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
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: name, UTI: UTI[mimeType] });
}

const UTI: Record<string, string> = {
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'org.openxmlformats.spreadsheetml.sheet',
  'text/csv': 'public.comma-separated-values-text',
  'application/json': 'public.json',
};
