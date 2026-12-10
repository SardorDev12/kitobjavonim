import { Image } from 'expo-image';
import { forwardRef } from 'react';
import { Text, View } from 'react-native';

import type { ShareCardData } from './card';

/** Logical size of the card; it is captured at 1080 × 1920 (3×). */
export const CARD_WIDTH = 360;
export const CARD_HEIGHT = 640;

/**
 * The shareable picture of the year. Drawn off-screen and captured as a PNG on
 * phones (see shareImage.ts); the web draws the same design on a canvas.
 */
export const ShareCard = forwardRef<View, { card: ShareCardData }>(function ShareCard({ card }, ref) {
  return (
    <View
      ref={ref}
      collapsable={false}
      pointerEvents="none"
      style={{ position: 'absolute', left: -5000, top: 0, width: CARD_WIDTH, height: CARD_HEIGHT, backgroundColor: '#1F5C4A', overflow: 'hidden' }}
    >
      <View style={{ position: 'absolute', width: 520, height: 520, borderRadius: 260, backgroundColor: '#5FB892', opacity: 0.3, left: -170, top: -150 }} />
      <View style={{ position: 'absolute', width: 400, height: 400, borderRadius: 200, backgroundColor: '#E2C37C', opacity: 0.26, right: -140, bottom: -120 }} />
      <View style={{ position: 'absolute', width: 190, height: 190, borderRadius: 42, backgroundColor: '#5FB892', opacity: 0.16, right: 28, top: 200, transform: [{ rotate: '24deg' }] }} />

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, gap: 14 }}>
        <Text style={{ color: '#fff', fontSize: 34, fontWeight: '800', textAlign: 'center' }}>{card.title}</Text>
        <Text style={{ color: '#9ADCBE', fontSize: 16, fontWeight: '700' }}>{card.name}</Text>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, width: '100%', justifyContent: 'space-between', marginTop: 8 }}>
          {card.tiles.map((tile, i) => (
            <View key={i} style={{ width: '48%', backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 20, paddingVertical: 16, alignItems: 'center' }}>
              <Text style={{ color: '#fff', fontSize: 40, lineHeight: 46, fontWeight: '900' }}>{tile.value}</Text>
              <Text style={{ color: '#fff', fontSize: 13, fontWeight: '700', opacity: 0.9 }}>{tile.label.toUpperCase()}</Text>
            </View>
          ))}
        </View>

        {card.chips.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
            {card.chips.map((chip, i) => (
              <View key={i} style={{ backgroundColor: 'rgba(0,0,0,0.22)', borderRadius: 99, paddingHorizontal: 14, paddingVertical: 7 }}>
                <Text style={{ color: '#fff', fontSize: 14, fontWeight: '700' }}>{chip}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <View style={{ alignItems: 'center', gap: 6, marginTop: 18 }}>
          <Image source={require('@/assets/images/icon.png')} style={{ width: 64, height: 64, borderRadius: 18 }} />
          <Text style={{ color: '#fff', fontSize: 28, fontWeight: '800' }}>{card.brand}</Text>
          <Text style={{ color: '#E2C37C', fontSize: 16, fontWeight: '700' }}>{card.url}</Text>
        </View>
      </View>
    </View>
  );
});
