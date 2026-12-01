import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { TDL_DATASETS, tdlApi, TdlKind, TdlPage } from '../../api/tdl.api';

export function TdlRecordsPanel({ siteId, permissionKey, isAdmin }: { siteId: string; permissionKey: string; isAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<TdlKind>('history');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [data, setData] = useState<TdlPage | null>(null);
  const [loadedScope, setLoadedScope] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const scope = `${permissionKey}:${siteId}:${kind}:${page}:${query}`;
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true); setData(null); setError('');
    tdlApi.list(kind, siteId, page, query, controller.signal).then(result => {
      if (!controller.signal.aborted) { setData(result); setLoadedScope(scope); }
    }).catch(err => { if (!controller.signal.aborted) setError(err.message || 'Unable to load TDL records.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [open, kind, siteId, page, query, scope, reload]);
  const visible = loadedScope === scope ? data : null;
  const button = (label: string, onPress: () => void, disabled = false) => <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={{ padding: 10, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, opacity: disabled ? 0.4 : 1, backgroundColor: 'white' }}><Text style={{ color: '#0f172a' }}>{label}</Text></TouchableOpacity>;
  return <View style={{ marginVertical: 16, padding: 14, backgroundColor: 'white', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 12, gap: 12 }}>
    {button(`${open ? 'Hide' : 'Show'} TDL loan records`, () => setOpen(v => !v))}
    {open && <>
      <Text>TDL snapshots reflect the export date. The recent-use list is a fleet estimate. Signed loan agreements remain separate.</Text>
      {isAdmin && <Text>Import and map CSV files in the Warranty Portal.</Text>}
      <ScrollView horizontal><View style={{ flexDirection: 'row', gap: 8 }}>{TDL_DATASETS.map(([value, label]) => <TouchableOpacity key={value} accessibilityRole="button" accessibilityState={{ selected: kind === value }} onPress={() => { setKind(value); setPage(1); }} style={{ padding: 10, borderRadius: 8, backgroundColor: kind === value ? '#e2e8f0' : '#f8fafc' }}><Text>{label}</Text></TouchableOpacity>)}</View></ScrollView>
      <TextInput accessibilityLabel="Search TDL records" value={search} onChangeText={setSearch} placeholder="Search this dataset" onSubmitEditing={() => { setQuery(search); setPage(1); }} style={{ borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, padding: 10 }} />
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{button('Search TDL records', () => { setQuery(search); setPage(1); })}{button('Refresh TDL records', () => setReload(v => v + 1), loading)}</View>
      {loading && <ActivityIndicator accessibilityLabel="Loading TDL records" />}
      {!!error && <View><Text accessibilityRole="alert" style={{ color: '#b91c1c' }}>{error}</Text>{button('Retry TDL records', () => setReload(v => v + 1))}</View>}
      {visible && <>
        <Text>{visible.total.toLocaleString()} matching records · Export date: {visible.sourceAsOf || 'No dataset imported'}</Text>
        {isAdmin && <Text>Source total: {visible.sourceTotal || 0} · Admin-only unmapped: {visible.unmapped || 0}</Text>}
        {!visible.items.length ? <Text>No TDL records are available for this selection.</Text> : <ScrollView horizontal><View>
          <View style={{ flexDirection: 'row', backgroundColor: '#f1f5f9' }}>{visible.columns.map(c => <Text key={c} style={{ width: 165, padding: 8, fontWeight: '700' }}>{c.replaceAll('_', ' ')}</Text>)}</View>
          {visible.items.map(item => <View key={item.id} style={{ flexDirection: 'row', borderBottomWidth: 1, borderColor: '#e2e8f0' }}>{visible.columns.map(c => <Text key={c} style={{ width: 165, padding: 8 }}>{item.data[c] || '—'}</Text>)}</View>)}
        </View></ScrollView>}
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>{button('Previous TDL page', () => setPage(visible.page - 1), visible.page <= 1)}<Text>Page {visible.page} of {visible.pages}</Text>{button('Next TDL page', () => setPage(visible.page + 1), visible.page >= visible.pages)}</View>
      </>}
    </>}
  </View>;
}
