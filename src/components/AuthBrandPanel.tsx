import Ionicons from '@/components/Ionicons';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import appIconAsset from '@/assets/images/brand-mark.png';
import { useI18n } from '@/lib/i18n';

// The brand's own colors rather than the active theme's: this panel is the
// first thing a new visitor sees, so it should look the same whichever color
// theme or light/dark mode they (or a previous user of the browser) picked.
const PANEL = '#213E33';
const INK = '#FFFDF8';
const GOLD = '#E0C179';

/**
 * The left half of the sign-in / sign-up screens on wide windows: who the app
 * is and what it does, beside the form. Phones don't show it.
 */
export function AuthBrandPanel() {
  const { t } = useI18n();

  const points: { icon: keyof typeof Ionicons.glyphMap; text: string }[] = [
    { icon: 'scan-outline', text: t('auth.panel.scan') },
    { icon: 'book-outline', text: t('auth.panel.progress') },
    { icon: 'swap-horizontal', text: t('auth.panel.swap') },
  ];

  return (
    <View style={styles.panel}>
      <View pointerEvents="none" style={[styles.circle, { width: 420, height: 420, borderRadius: 210, top: -140, right: -120, opacity: 0.07 }]} />
      <View pointerEvents="none" style={[styles.circle, { width: 300, height: 300, borderRadius: 150, bottom: -110, left: -80, opacity: 0.05 }]} />

      <View style={styles.brandRow}>
        <Image source={appIconAsset} style={styles.icon} />
        <Text style={styles.brand}>Shelfie</Text>
      </View>

      <View style={styles.middle}>
        <Text style={styles.headline}>{t('auth.welcomeTitle')}</Text>
        <View style={styles.points}>
          {points.map((point) => (
            <View key={point.icon} style={styles.point}>
              <View style={styles.pointIcon}>
                <Ionicons name={point.icon} size={18} color={GOLD} />
              </View>
              <Text style={styles.pointText}>{point.text}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1, backgroundColor: PANEL, padding: 48, justifyContent: 'space-between', overflow: 'hidden' },
  circle: { position: 'absolute', backgroundColor: INK },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 44, height: 44, borderRadius: 12 },
  brand: { color: INK, fontSize: 24, fontWeight: '800', letterSpacing: -0.4 },
  middle: { gap: 32, maxWidth: 440 },
  headline: { color: INK, fontSize: 40, lineHeight: 46, fontWeight: '800', letterSpacing: -0.8 },
  points: { gap: 16 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  pointIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(224,193,121,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pointText: { color: 'rgba(255,253,248,0.82)', fontSize: 16, lineHeight: 22, flex: 1 },
});
