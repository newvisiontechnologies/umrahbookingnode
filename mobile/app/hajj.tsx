import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { Form, type FormField } from '@/components/Form';
import { Card, H1, P, Screen } from '@/components/ui';

const F: FormField[] = [
  { name: 'fullName', label: 'Full name (as in passport)', required: true },
  { name: 'guardianName', label: "Father's or husband's name", required: true },
  { name: 'gender', label: 'Gender', required: true, options: [['male', 'Male'], ['female', 'Female']] },
  { name: 'dateOfBirth', label: 'Date of birth', type: 'date', required: true },
  { name: 'cnic', label: 'CNIC number', type: 'number', required: true },
  { name: 'passportNo', label: 'Passport number' },
  { name: 'passportExpiry', label: 'Passport expiry', type: 'date' },
  { name: 'phone', label: 'Phone', type: 'tel', required: true },
  { name: 'whatsapp', label: 'WhatsApp', type: 'tel' },
  { name: 'email', label: 'Email', type: 'email' },
  { name: 'address', label: 'Full address', required: true },
  { name: 'city', label: 'City', required: true },
  { name: 'province', label: 'Province', required: true, options: [['Punjab', 'Punjab'], ['Sindh', 'Sindh'], ['Khyber Pakhtunkhwa', 'KP'], ['Balochistan', 'Balochistan'], ['Islamabad', 'Islamabad'], ['Gilgit-Baltistan', 'GB'], ['AJK', 'AJK']] },
  { name: 'mehramName', label: 'Mehram name (for women)' },
  { name: 'mehramRelation', label: 'Mehram relation' },
  { name: 'groupSize', label: 'People in the group', type: 'number' },
  { name: 'preferredPackage', label: 'Preferred package' },
  { name: 'previousHajj', label: 'Previous Hajj', options: [['no', 'No'], ['yes', 'Yes']] },
  { name: 'previousHajjYear', label: 'Year of previous Hajj', type: 'number' },
  { name: 'emergencyName', label: 'Emergency contact name' },
  { name: 'emergencyPhone', label: 'Emergency contact phone', type: 'tel' },
  { name: 'photo', label: 'Photo', type: 'file' },
  { name: 'cnicCopy', label: 'CNIC copy', type: 'pdf' },
  { name: 'passportCopy', label: 'Passport copy', type: 'pdf' },
];

export default function Hajj() {
  const [text, setText] = useState<string>();
  useEffect(() => { api<{ content?: { hajjText?: string } }>('/settings').then((r) => setText(r.content?.hajjText)).catch(() => {}); }, []);
  return (
    <Screen>
      <Card style={{ backgroundColor: '#F3DE9A' }}><P style={{ fontWeight: '700' }}>Hajj 2027 bookings are full.</P></Card>
      <H1>Hajj 2028 registration</H1>
      <P muted>Packages follow the Ministry rules. No fee is paid online; our team will contact you.</P>
      {text && <Card><P>{text}</P></Card>}
      <Form path="/me/hajj/register" fields={F} submit="Submit registration" done="Thank you. Your Hajj 2028 registration is received. Our team will contact you. Keep your acknowledgement slip." link={{ key: 'acknowledgement', label: 'Download acknowledgement (PDF)' }} />
    </Screen>
  );
}
