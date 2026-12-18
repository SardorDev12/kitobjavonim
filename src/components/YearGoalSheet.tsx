import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button, Sheet, Text, TextField } from '@/components/ui';
import { clampYearGoal, setYearlyGoal } from '@/features/reading/yearlyGoal';
import { useI18n } from '@/lib/i18n';
import { useTheme } from '@/theme';

const PRESETS = [12, 24, 36, 52];

/** Pick how many books to finish this year from a few presets or type any number. */
export function YearGoalSheet({ visible, onClose, year, goal }: { visible: boolean; onClose: () => void; year: number; goal: number | null }) {
  const theme = useTheme();
  const { t } = useI18n();
  const [text, setText] = useState(String(goal ?? 24));

  useEffect(() => {
    if (visible) setText(String(goal ?? 24));
  }, [visible, goal]);

  const value = Number(text);
  const valid = Number.isFinite(value) && value >= 1;

  function save() {
    if (!valid) return;
    setYearlyGoal(year, clampYearGoal(value));
    onClose();
  }

  return (
    <Sheet visible={visible} onClose={onClose} title={t('reading.yearGoal.sheetTitle')}>
      <Text variant="body" color="textMuted">
        {t('reading.yearGoal.setPrompt')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, marginTop: theme.spacing.md }}>
        {PRESETS.map((books) => {
          const selected = Number(text) === books;
          return (
            <Pressable
              key={books}
              onPress={() => setText(String(books))}
              accessibilityRole="button"
              style={({ pressed }) => [
                {
                  paddingHorizontal: 18,
                  paddingVertical: 10,
                  borderRadius: theme.radius.pill,
                  backgroundColor: selected ? theme.colors.primary : theme.colors.primarySoft,
                },
                pressed && { opacity: 0.7 },
              ]}
            >
              <Text variant="label" style={{ color: selected ? theme.colors.textInverted : theme.colors.primaryOnSoft, fontWeight: '700' }}>
                {books}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <TextField
        containerStyle={{ marginTop: theme.spacing.md }}
        label={t('reading.yearGoal.field')}
        value={text}
        onChangeText={(next) => setText(next.replace(/[^0-9]/g, ''))}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={4}
        returnKeyType="done"
        onSubmitEditing={save}
      />
      <Button title={t('common.save')} block disabled={!valid} onPress={save} style={{ marginTop: theme.spacing.md }} />
    </Sheet>
  );
}
