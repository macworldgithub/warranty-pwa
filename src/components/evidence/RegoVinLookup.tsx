import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Input } from '../common/Input';
import { Button } from '../common/Button';
import { vehicleApi } from '../../api/vehicle.api';
import type { DecodeRegoResponse, RegistrationState } from '../../types';

export function RegoVinLookup({ onFound, onBusyChange, onClear, resetKey, disabled = false }: {
  onClear?: () => void;
  resetKey?: string;
  disabled?: boolean;
  onFound: (vehicle: DecodeRegoResponse) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [rego, setRego] = useState('');
  const [state, setState] = useState<RegistrationState | ''>('VIC');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const populatedVin = useRef<string | undefined>(undefined);
  const active = useRef<AbortController | null>(null);
  const normalized = rego.replace(/[ -]/g, '').toUpperCase();
  const valid = /^[A-Z0-9]{1,9}$/.test(normalized) && Boolean(state);
  useEffect(() => () => { active.current?.abort(); }, []);
  function reset() {
    if (populatedVin.current && resetKey === populatedVin.current) onClear?.();
    populatedVin.current = undefined;
    active.current?.abort(); active.current = null;
    setBusy(false); onBusyChange(false); setMessage(''); setFailed(false);
  }
  useEffect(() => {
    if (active.current) reset();
    if (populatedVin.current !== resetKey) populatedVin.current = undefined;
  }, [resetKey]);
  async function lookup() {
    if (!valid || disabled || active.current) return;
    const controller = new AbortController(); active.current = controller;
    setBusy(true); onBusyChange(true); setFailed(false); setMessage('Looking up registration…');
    try {
      const vehicle = await vehicleApi.decodeRego(normalized, state as RegistrationState, controller.signal);
      if (active.current !== controller) return;
      if (vehicle.rego?.replace(/[ -]/g, '').toUpperCase() !== normalized || vehicle.state !== state) throw new Error('The returned registration does not match. Check the Rego and state, then retry.');
      if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vehicle.vin || '')) throw new Error('No valid VIN was returned. Check the registration or enter the VIN manually.');
      populatedVin.current = vehicle.vin;
      onFound(vehicle);
      setMessage('VIN and available vehicle details populated. Confirm the details against the vehicle.');
    } catch (error) {
      if (active.current !== controller || controller.signal.aborted) return;
      setFailed(true); setMessage(error instanceof Error ? error.message : 'Registration lookup failed. Please retry.');
    } finally {
      if (active.current === controller) { active.current = null; setBusy(false); onBusyChange(false); }
    }
  }
  return <View style={{ gap: 10 }}>
    <Text style={{ fontWeight: '700', color: '#0f172a' }}>Find VIN from registration</Text>
    <Input accessibilityLabel="Australian Rego" label="Australian Rego" value={rego} maxLength={12} placeholder="e.g. ABC123" onChangeText={value => { reset(); setRego(value.toUpperCase()); }} />
    <label style={{ fontSize: 13, fontWeight: 600 }}>Registration state
      <select aria-label="Registration state" value={state} onChange={event => { reset(); setState(event.target.value as RegistrationState); }} style={{ display: 'block', width: '100%', padding: 12, marginTop: 6, border: '1px solid #cbd5e1', borderRadius: 8, background: 'white' }}>
        <option value="">Select state</option>{['ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA'].map(value => <option key={value} value={value}>{value}</option>)}
      </select>
    </label>
    <Button title={busy ? 'Looking up…' : failed ? 'Retry Rego Lookup' : 'Look Up Rego'} disabled={!valid || disabled || busy} onPress={lookup} />
    {busy && <ActivityIndicator accessibilityLabel="Looking up vehicle" />}
    {!!message && <Text accessibilityRole={failed ? 'alert' : undefined} accessibilityLiveRegion="polite" style={{ fontSize: 12, color: failed ? '#b91c1c' : '#475569' }}>{message}</Text>}
  </View>;
}
