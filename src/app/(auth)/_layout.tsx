import { Stack } from 'expo-router';
import { View } from 'react-native';

import { AuthBrandPanel } from '@/components/AuthBrandPanel';
import { useLayout, useTheme } from '@/theme';

export default function AuthLayout() {
  const theme = useTheme();
  const { isWide } = useLayout();

  return (
    // On wide windows the form sits beside a brand panel; on phones it is the
    // whole screen, as before.
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: theme.colors.background }}>
      {isWide ? <AuthBrandPanel /> : null}
      <View style={{ flex: isWide ? 1.1 : 1 }}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: theme.colors.background },
          }}
        >
          <Stack.Screen name="sign-in" />
          <Stack.Screen name="sign-up" />
          <Stack.Screen name="forgot-password" />
        </Stack>
      </View>
    </View>
  );
}
