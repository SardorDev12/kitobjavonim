import Ionicons from '@/components/Ionicons';
import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { BackHeader, Button, Card, EmptyState, LoadingState, Screen, Text } from '@/components/ui';
import { describeError } from '@/lib/errors';
import {
  buildTable,
  countColumns,
  EXPORT_GROUPS,
  EXPORT_MIME,
  exportFileName,
  toCsv,
  toJson,
  toXlsx,
  type ExportFormat,
  type ExportGroupKey,
} from '@/lib/exportLibrary';
import { saveExport, SharingUnavailableError } from '@/lib/exportFile';
import { useI18n } from '@/lib/i18n';
import { fetchCategoryIdsByBook } from '@/lib/queries/categories';
import { useLibrary } from '@/lib/queries/library';
import { useCategoryOptions } from '@/lib/queries/reference';
import { Platform } from 'react-native';
import { useTheme } from '@/theme';

const FORMATS: { key: ExportFormat; label: string }[] = [
  { key: 'xlsx', label: 'Excel' },
  { key: 'csv', label: 'CSV' },
  { key: 'json', label: 'JSON' },
];

type Ready = { name: string; mime: string; data: string | Uint8Array; columns: number };

/** Saves every book, with all its details, as an Excel, CSV or JSON file. */
export default function ExportScreen() {
  const theme = useTheme();
  const { t } = useI18n();
  const { data: library, isPending } = useLibrary();
  const categoryOptions = useCategoryOptions();

  const [format, setFormat] = useState<ExportFormat>('xlsx');
  const [groups, setGroups] = useState<ExportGroupKey[]>(['read', 'copy', 'listing']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState<Ready | null>(null);
  const exporting = useRef(false);

  const entries = library ?? [];
  const columns = countColumns(groups);
  const ext = `.${format}`;

  // A preview of the first two books, with the first few columns.
  const preview = useMemo(() => {
    const table = buildTable(entries.slice(0, 2), groups, { categories: {} });
    return { headers: table.headers.slice(0, 6), rows: table.rows.map((row) => row.slice(0, 6)) };
    // entries changes identity with the library data only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [library, groups]);

  function toggle(key: ExportGroupKey) {
    setReady(null);
    setGroups((current) => (current.includes(key) ? current.filter((g) => g !== key) : [...current, key]));
  }

  async function run() {
    if (exporting.current || entries.length === 0) return;
    exporting.current = true;
    setBusy(true);
    setError(null);
    setReady(null);
    try {
      // Category names come from a lookup by copy; ids become the labels the person sees.
      const labels = new Map(categoryOptions.map((option) => [option.value, option.label]));
      const idsByBook = await fetchCategoryIdsByBook(entries.map((entry) => entry.id));
      const categories: Record<string, string[]> = {};
      for (const [bookId, ids] of Object.entries(idsByBook)) {
        categories[bookId] = ids.map((id) => labels.get(id)).filter((label): label is string => Boolean(label));
      }

      const table = buildTable(entries, groups, { categories });
      const data = format === 'xlsx' ? await toXlsx(table) : format === 'csv' ? toCsv(table) : toJson(table);
      const file: Ready = { name: exportFileName(format), mime: EXPORT_MIME[format], data, columns: table.headers.length };
      await saveExport(file.name, file.mime, file.data);
      setReady(file);
    } catch (cause) {
      setError(cause instanceof SharingUnavailableError ? t('export.needsUpdate') : describeError(cause, t));
    } finally {
      exporting.current = false;
      setBusy(false);
    }
  }

  async function shareAgain() {
    if (!ready) return;
    try {
      await saveExport(ready.name, ready.mime, ready.data);
    } catch (cause) {
      setError(cause instanceof SharingUnavailableError ? t('export.needsUpdate') : describeError(cause, t));
    }
  }

  const stat = (value: string, label: string) => (
    <View style={{ flex: 1, minWidth: 0, backgroundColor: theme.colors.surfaceSunken, borderRadius: theme.radius.md + 2, padding: theme.spacing.md - 2 }}>
      <Text style={{ fontSize: 18, lineHeight: 24, fontWeight: '800' }} numberOfLines={1}>
        {value}
      </Text>
      <Text variant="micro" color="textMuted">
        {label}
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <BackHeader size="page" label={t('tabs.profile')} />
      <Screen size="page" scroll>
        <View style={{ gap: theme.spacing.lg, paddingBottom: theme.spacing.lg }}>
          <View style={{ gap: theme.spacing.xs }}>
            <Text variant="display">{t('export.title')}</Text>
            <Text variant="body" color="textMuted">
              {t('export.intro')}
            </Text>
          </View>

          {isPending ? (
            <LoadingState />
          ) : entries.length === 0 ? (
            <EmptyState icon="library-outline" title={t('export.empty')} />
          ) : (
            <>
              <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
                {stat(String(entries.length), t('export.statBooks'))}
                {stat(String(columns), t('export.statColumns'))}
                {stat(ext, t('export.statFile'))}
              </View>

              <View style={{ gap: theme.spacing.sm }}>
                <Text variant="micro" color="textSubtle" style={{ letterSpacing: 0.8 }}>
                  {t('export.format').toUpperCase()}
                </Text>
                <View style={{ flexDirection: 'row', backgroundColor: theme.colors.surfaceSunken, borderRadius: theme.radius.lg, padding: 3, gap: 2 }}>
                  {FORMATS.map((option) => {
                    const active = option.key === format;
                    return (
                      <Pressable
                        key={option.key}
                        onPress={() => {
                          setFormat(option.key);
                          setReady(null);
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={[
                          { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: theme.spacing.md - 2, borderRadius: theme.radius.md + 2 },
                          active && { backgroundColor: theme.scheme === 'dark' ? theme.layer.floating : theme.colors.surfaceRaised, ...theme.shadow.card },
                        ]}
                      >
                        <Text variant="label" color={active ? 'text' : 'textMuted'} style={{ fontWeight: active ? '700' : '500' }}>
                          {option.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={{ gap: theme.spacing.sm }}>
                <Text variant="micro" color="textSubtle" style={{ letterSpacing: 0.8 }}>
                  {t('export.include').toUpperCase()}
                </Text>
                <Card style={{ borderRadius: theme.radius.xl, paddingVertical: theme.spacing.xs }}>
                  {EXPORT_GROUPS.map((group, index) => {
                    const on = group.required || groups.includes(group.key);
                    return (
                      <Pressable
                        key={group.key}
                        disabled={group.required}
                        onPress={() => toggle(group.key)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on, disabled: group.required }}
                        style={[
                          { flexDirection: 'row', gap: theme.spacing.md, paddingVertical: theme.spacing.md, alignItems: 'flex-start', opacity: group.required ? 0.85 : 1 },
                          index > 0 && { borderTopWidth: 1, borderTopColor: theme.colors.border },
                        ]}
                      >
                        <View
                          style={{
                            width: 22,
                            height: 22,
                            borderRadius: 7,
                            borderWidth: 2,
                            borderColor: on ? theme.colors.primary : theme.colors.borderStrong,
                            backgroundColor: on ? theme.colors.primary : 'transparent',
                            alignItems: 'center',
                            justifyContent: 'center',
                            marginTop: 1,
                          }}
                        >
                          {on ? <Ionicons name="checkmark" size={14} color={theme.colors.textInverted} /> : null}
                        </View>
                        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                          <Text variant="bodyStrong">{t(`export.group.${group.key}` as 'export.group.book')}</Text>
                          <Text variant="caption" color="textMuted">
                            {t(`export.group.${group.key}.desc` as 'export.group.book.desc')}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </Card>
              </View>

              <View style={{ gap: theme.spacing.sm }}>
                <Text variant="micro" color="textSubtle" style={{ letterSpacing: 0.8 }}>
                  {t('export.preview').toUpperCase()}
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.md }}>
                  <View>
                    <View style={{ flexDirection: 'row', backgroundColor: theme.colors.surfaceSunken }}>
                      {preview.headers.map((header) => (
                        <Text key={header} variant="micro" color="textMuted" numberOfLines={1} style={{ width: 120, padding: 8, fontWeight: '700' }}>
                          {header}
                        </Text>
                      ))}
                    </View>
                    {preview.rows.map((row, rowIndex) => (
                      <View key={rowIndex} style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: theme.colors.border }}>
                        {row.map((value, i) => (
                          <Text key={i} variant="micro" numberOfLines={1} style={{ width: 120, padding: 8 }}>
                            {value === null || value === '' ? '—' : String(value)}
                          </Text>
                        ))}
                      </View>
                    ))}
                  </View>
                </ScrollView>
              </View>

              {error ? (
                <Text variant="caption" style={{ color: theme.colors.danger }}>
                  {error}
                </Text>
              ) : null}

              {ready ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, backgroundColor: theme.colors.primarySoft, borderRadius: theme.radius.lg, padding: theme.spacing.md }}>
                  <View style={{ width: 40, height: 48, borderRadius: theme.radius.sm, backgroundColor: theme.colors.surfaceRaised, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontSize: 10, fontWeight: '800', color: theme.colors.primary }}>{ext.slice(1).toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text variant="bodyStrong" style={{ color: theme.colors.primaryOnSoft }}>
                      {Platform.OS === 'web' ? t('export.downloaded') : t('export.readyTitle')}
                    </Text>
                    <Text variant="caption" numberOfLines={1} style={{ color: theme.colors.primaryOnSoft, opacity: 0.85 }}>
                      {ready.name}
                    </Text>
                    <Text variant="micro" style={{ color: theme.colors.primaryOnSoft, opacity: 0.85 }}>
                      {t('export.readyBody', { books: entries.length, columns: ready.columns })}
                    </Text>
                  </View>
                </View>
              ) : null}

              <Button
                title={busy ? t('export.working') : t('export.action', { ext })}
                icon="cloud-download-outline"
                loading={busy}
                onPress={run}
                fullWidth
              />
              {ready && Platform.OS !== 'web' ? (
                <Button title={t('export.share')} variant="tint" icon="share-outline" onPress={shareAgain} fullWidth />
              ) : null}
            </>
          )}
        </View>
      </Screen>
    </View>
  );
}
