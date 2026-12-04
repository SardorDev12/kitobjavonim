import { useState } from 'react';
import { View } from 'react-native';

import { Button, Sheet, Text } from '@/components/ui';
import { restartIntoUpdate, useUpdateReady } from '@/features/updates/backgroundUpdate';
import { useI18n } from '@/lib/i18n';
import { useTheme } from '@/theme';

/**
 * "A new version has been downloaded — restart to use it", shown once the
 * background check (features/updates/backgroundUpdate.ts) has fetched one.
 * "Not now" simply dismisses it: the new version starts on the next launch.
 */
export function UpdateReadyPrompt() {
  const theme = useTheme();
  const { t } = useI18n();
  const ready = useUpdateReady();
  const [dismissed, setDismissed] = useState(false);

  if (!ready || dismissed) return null;

  return (
    <Sheet visible onClose={() => setDismissed(true)} title={t('update.readyTitle')}>
      <View style={{ gap: theme.spacing.lg }}>
        <Text variant="body" color="textMuted">
          {t('update.readyBody')}
        </Text>
        <Button title={t('update.restart')} fullWidth onPress={restartIntoUpdate} />
        <Button title={t('update.notNow')} variant="ghost" fullWidth onPress={() => setDismissed(true)} />
      </View>
    </Sheet>
  );
}
