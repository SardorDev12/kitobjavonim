import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

/**
 * A slide's background: a flat vivid colour with three big shapes drifting
 * slowly behind the content. `t` is seconds since the slide appeared.
 */
export function Frame({
  bg,
  accent,
  accent2,
  t,
  scale,
  children,
}: {
  bg: string;
  accent: string;
  accent2: string;
  t: number;
  scale: number;
  children: ReactNode;
}) {
  const s = scale;
  return (
    <View style={[styles.fill, { backgroundColor: bg }]}>
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          width: 560 * s,
          height: 560 * s,
          borderRadius: 280 * s,
          backgroundColor: accent,
          opacity: 0.3,
          left: (-190 + 34 * Math.sin(t * 0.6)) * s,
          top: (-170 + 26 * Math.cos(t * 0.5)) * s,
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          width: 440 * s,
          height: 440 * s,
          borderRadius: 220 * s,
          backgroundColor: accent2,
          opacity: 0.26,
          right: (-150 + 28 * Math.cos(t * 0.55)) * s,
          bottom: (-130 + 32 * Math.sin(t * 0.42)) * s,
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          width: 200 * s,
          height: 200 * s,
          borderRadius: 44 * s,
          backgroundColor: accent,
          opacity: 0.16,
          right: 30 * s,
          top: 230 * s,
          transform: [{ rotate: `${t * 10}deg` }],
        }}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1, overflow: 'hidden' } });
