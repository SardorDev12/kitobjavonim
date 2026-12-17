import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

/**
 * A donut split into colored shares, drawn with short ticks like ProgressRing
 * (the app has no SVG library). `parts` are drawn clockwise from the top.
 */
export function DonutRing({
  size,
  parts,
  trackColor,
  thickness = 14,
  segments = 72,
  children,
}: {
  size: number;
  parts: { value: number; color: string }[];
  trackColor: string;
  thickness?: number;
  segments?: number;
  children?: ReactNode;
}) {
  const radius = size / 2;
  const tickWidth = Math.max(2, ((2 * Math.PI * (radius - thickness / 2)) / segments) * 0.8);
  const total = parts.reduce((sum, part) => sum + part.value, 0);

  // Each tick takes the color of the share its position falls in.
  const colors: string[] = [];
  if (total > 0) {
    let used = 0;
    for (const part of parts) {
      used += part.value;
      const upTo = Math.round((used / total) * segments);
      while (colors.length < upTo) colors.push(part.color);
    }
  }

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
              backgroundColor: colors[index] ?? trackColor,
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
