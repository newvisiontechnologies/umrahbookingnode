import { useState } from 'react';
import { Linking } from 'react-native';
import { api, ORIGIN, type Upload } from '@/lib/api';
import { pickFile } from '@/lib/pick';
import { Button, C, Card, Chips, ErrorText, Field, Group, P } from './ui';

export type FormField = { name: string; label: string; type?: 'text' | 'tel' | 'email' | 'number' | 'date' | 'password' | 'file' | 'pdf'; required?: boolean; options?: [string, string][] };

/** A form that posts every field, photos and PDFs included, to the API. */
export function Form({ path, fields, submit, done, link }: { path: string; fields: FormField[]; submit: string; done: string; link?: { key: string; label: string } }) {
  const [v, setV] = useState<Record<string, string | Upload | undefined>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const [result, setResult] = useState<Record<string, string>>();
  const missing = fields.filter((f) => f.required && !v[f.name]);
  const send = async () => {
    setBusy(true); setErr(undefined);
    try { setResult(await api<Record<string, string>>(path, { form: v })); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  if (result) return (
    <Card style={{ backgroundColor: '#ECFDF3' }}>
      <P style={{ color: C.navy }}>{done}</P>
      {link && result[link.key] && <Button title={link.label} onPress={() => Linking.openURL(ORIGIN + result[link.key])} />}
    </Card>
  );
  return (
    <Card>
      {fields.map((f) => {
        const label = `${f.label}${f.required ? ' *' : ''}`;
        if (f.options) return <Group key={f.name} label={label}><Chips value={v[f.name] as string | undefined} options={f.options} onChange={(x) => setV({ ...v, [f.name]: x })} /></Group>;
        if (f.type === 'file' || f.type === 'pdf') {
          const file = v[f.name] as Upload | undefined;
          return <Button key={f.name} kind="outline" title={file ? `${f.label}: ✓ ${file.name}` : `Add ${f.label.toLowerCase()}`} onPress={async () => setV({ ...v, [f.name]: (await pickFile({ pdf: f.type === 'pdf', title: f.label })) ?? file })} />;
        }
        return (
          <Field key={f.name} label={f.type === 'date' ? `${label} (YYYY-MM-DD)` : label} value={(v[f.name] as string) ?? ''} onChangeText={(x) => setV({ ...v, [f.name]: x })} secureTextEntry={f.type === 'password'}
            keyboardType={f.type === 'tel' ? 'phone-pad' : f.type === 'email' ? 'email-address' : f.type === 'number' ? 'number-pad' : f.type === 'date' ? 'numbers-and-punctuation' : 'default'} autoCapitalize={f.type === 'email' || f.type === 'password' ? 'none' : 'sentences'} />
        );
      })}
      <ErrorText text={err} />
      <Button title={submit} onPress={send} busy={busy} disabled={missing.length > 0} />
      {missing.length > 0 && <P small muted>Fill in the fields marked *</P>}
    </Card>
  );
}
