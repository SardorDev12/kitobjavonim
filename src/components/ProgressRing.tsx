import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

/**
 * A ring made of short ticks — filled ones show progress. Drawn with plain
 * views (the app has no SVG library), and the ticks keep it crisp at any size.
 */
export function ProgressRing({
  size,
  progress,
  color,
  trackColor,
  thickness = 10,
  segments = 90,
  children,
}: {
  size: number;
  /** 0 to 1. */
  progress: number;
  color: string;
  trackColor: string;
  thickness?: number;
  segments?: number;
  children?: ReactNode;
}) {
  const radius = size / 2;
  const tickWidth = Math.max(2, ((2 * Math.PI * (radius - thickness / 2)) / segments) * 0.55);
  const filled = Math.round(Math.max(0, Math.min(1, progress)) * segments);

  return (
    <View style={{ width: size, height: size }}>
      {Array.from({ length: segments }, (_, index) => (
        <View
          key={index}
          style={[
            styles.tick,
            {
              left: radius - tickWidth / 2,
              top: radius - thickness / 2,
              width: tickWidth,
              height: thickness,
              borderRadius: tickWidth / 2,
              backgroundColor: index < filled ? color : trackColor,
              transform: [{ rotate: `${(index / segments) * 360}deg` }, { translateY: -(radius - thickness / 2) }],
            },
          ]}
        />
      ))}
      <View style={styles.center}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  tick: { position: 'absolute' },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
});
