import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Counts } from '@/lib/types';

export const C = { brand: '#1FA055', navy: '#1B3A6B', gold: '#F3DE9A', ink: '#1F2937', muted: '#6B7280', mist: '#F3F6FA', line: '#E5E7EB', red: '#B91C1C', amber: '#B45309', white: '#FFFFFF' };

export function Screen({ children, padded = true, edges }: { children: ReactNode; padded?: boolean; edges?: ('top' | 'bottom')[] }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.mist }} edges={edges ?? []}>
      <ScrollView contentContainerStyle={padded ? { padding: 16, paddingBottom: 40, gap: 12 } : undefined} keyboardShouldPersistTaps="handled">{children}</ScrollView>
    </SafeAreaView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function H1({ children }: { children: ReactNode }) { return <Text style={s.h1}>{children}</Text>; }
export function H2({ children }: { children: ReactNode }) { return <Text style={s.h2}>{children}</Text>; }
export function P({ children, muted, small, style }: { children: ReactNode; muted?: boolean; small?: boolean; style?: object }) {
  return <Text style={[{ color: muted ? C.muted : C.ink, fontSize: small ? 12 : 15, lineHeight: small ? 17 : 21 }, style]}>{children}</Text>;
}

export function Button({ title, onPress, kind = 'primary', disabled, busy, small }: { title: string; onPress: () => void; kind?: 'primary' | 'outline' | 'navy'; disabled?: boolean; busy?: boolean; small?: boolean }) {
  const bg = kind === 'primary' ? C.brand : kind === 'navy' ? C.navy : C.white;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!(disabled || busy) }} onPress={onPress} disabled={disabled || busy}
      style={({ pressed }) => [s.btn, small && s.btnSmall, { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 }, kind === 'outline' && { borderWidth: 1, borderColor: C.line }]}>
      {busy ? <ActivityIndicator color={kind === 'outline' ? C.navy : C.white} /> : <Text style={{ color: kind === 'outline' ? C.navy : C.white, fontWeight: '700', fontSize: small ? 13 : 15 }}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor="#9CA3AF" style={s.input} accessibilityLabel={label} {...props} />
    </View>
  );
}

export function Group({ label, children }: { label: string; children: ReactNode }) {
  return <View style={{ gap: 6 }}><Text style={s.label}>{label}</Text>{children}</View>;
}

export function Chips<T extends string>({ value, options, onChange }: { value?: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map(([v, l]) => (
        <Pressable key={v} onPress={() => onChange(v)} accessibilityRole="radio" accessibilityState={{ selected: value === v }} style={[s.chip, value === v && s.chipOn]}>
          <Text style={{ color: value === v ? C.white : C.navy, fontWeight: '600', fontSize: 13 }}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const ROWS: [keyof Counts, string][] = [['adults', 'Adults'], ['childrenWithBed', 'Children (bed)'], ['childrenNoBed', 'Children (no bed)'], ['infants', 'Infants']];
export function TravellerCounts({ value, onChange }: { value: Counts; onChange: (c: Counts) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {ROWS.map(([k, label]) => (
        <View key={k} style={{ width: '48%' }}>
          <Text style={s.label}>{label}</Text>
          <View style={s.stepper}>
            <Pressable onPress={() => onChange({ ...value, [k]: Math.max(k === 'adults' ? 1 : 0, value[k] - 1) })} accessibilityLabel={`Fewer ${label}`} style={s.step}><Text style={s.stepTxt}>−</Text></Pressable>
            <Text style={{ flex: 1, textAlign: 'center', fontWeight: '700', color: C.ink }}>{value[k]}</Text>
            <Pressable onPress={() => onChange({ ...value, [k]: value[k] + 1 })} accessibilityLabel={`More ${label}`} style={s.step}><Text style={s.stepTxt}>+</Text></Pressable>
          </View>
        </View>
      ))}
    </View>
  );
}

export function Badge({ text, tone = 'green' }: { text: string; tone?: 'green' | 'amber' | 'red' | 'gray' | 'blue' }) {
  const t = { green: ['#DCFCE7', '#166534'], amber: ['#FEF3C7', '#92400E'], red: ['#FEE2E2', '#991B1B'], gray: ['#F3F4F6', '#374151'], blue: ['#DBEAFE', '#1E40AF'] }[tone];
  return <Text style={{ alignSelf: 'flex-start', backgroundColor: t[0], color: t[1], fontSize: 12, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' }}>{text}</Text>;
}

export function Row({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, style]}>{children}</View>;
}

export function Loading() { return <ActivityIndicator style={{ marginTop: 40 }} color={C.brand} />; }
export function ErrorText({ text }: { text?: string }) { return text ? <Text style={{ color: C.red }} accessibilityRole="alert">{text}</Text> : null; }

export const s = StyleSheet.create({
  card: { backgroundColor: C.white, borderRadius: 16, padding: 14, gap: 8, borderWidth: 1, borderColor: '#EEF0F3' },
  h1: { fontSize: 24, fontWeight: '800', color: C.navy },
  h2: { fontSize: 17, fontWeight: '700', color: C.navy },
  label: { fontSize: 13, fontWeight: '600', color: C.muted },
  input: { borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: C.ink, backgroundColor: C.white },
  btn: { borderRadius: 12, paddingVertical: 13, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  btnSmall: { paddingVertical: 8, paddingHorizontal: 12 },
  chip: { borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: C.white },
  chipOn: { backgroundColor: C.brand, borderColor: C.brand },
  stepper: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: C.line, borderRadius: 12, backgroundColor: C.white, marginTop: 4 },
  step: { paddingHorizontal: 14, paddingVertical: 8 },
  stepTxt: { fontSize: 20, color: C.navy },
});
