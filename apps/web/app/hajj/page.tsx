import type { Metadata } from 'next';
import { MultipartForm, type Field } from '@/components/MultipartForm';
import { tryApi, type SiteContent } from '@/lib/api';
export const metadata: Metadata = { title: 'Hajj 2028 Registration' };
const F: Field[] = [
  { name: 'fullName', label: 'Full name (as in passport)', required: true },
  { name: 'guardianName', label: "Father's or husband's name", required: true },
  { name: 'gender', label: 'Gender', required: true, options: [['male', 'Male'], ['female', 'Female']] },
  { name: 'dateOfBirth', label: 'Date of birth', type: 'date', required: true },
  { name: 'cnic', label: 'CNIC number', required: true },
  { name: 'passportNo', label: 'Passport number' },
  { name: 'passportExpiry', label: 'Passport expiry', type: 'date' },
  { name: 'phone', label: 'Phone', type: 'tel', required: true },
  { name: 'whatsapp', label: 'WhatsApp', type: 'tel' },
  { name: 'email', label: 'Email', type: 'email' },
  { name: 'address', label: 'Full address', required: true, span: true },
  { name: 'city', label: 'City', required: true },
  { name: 'province', label: 'Province', required: true, options: [['Punjab', 'Punjab'], ['Sindh', 'Sindh'], ['Khyber Pakhtunkhwa', 'Khyber Pakhtunkhwa'], ['Balochistan', 'Balochistan'], ['Islamabad', 'Islamabad Capital Territory'], ['Gilgit-Baltistan', 'Gilgit-Baltistan'], ['AJK', 'Azad Jammu and Kashmir']] },
  { name: 'mehramName', label: 'Mehram name (for women)' },
  { name: 'mehramRelation', label: 'Mehram relation' },
  { name: 'groupSize', label: 'People in the group', type: 'number' },
  { name: 'preferredPackage', label: 'Preferred package' },
  { name: 'previousHajj', label: 'Previous Hajj', options: [['no', 'No'], ['yes', 'Yes']] },
  { name: 'previousHajjYear', label: 'Year of previous Hajj', type: 'number' },
  { name: 'emergencyName', label: 'Emergency contact name' },
  { name: 'emergencyPhone', label: 'Emergency contact phone', type: 'tel' },
  { name: 'photo', label: 'Photo', type: 'file', accept: 'image/*' },
  { name: 'cnicCopy', label: 'CNIC copy', type: 'file', accept: 'image/*,application/pdf' },
  { name: 'passportCopy', label: 'Passport copy', type: 'file', accept: 'image/*,application/pdf' },
];
export default async function Hajj() {
  const s = await tryApi<{ content?: SiteContent }>('/settings');
  return (
    <div className="container-x py-8">
      <div className="rounded-2xl bg-gold p-4 font-semibold text-navy">Hajj 2027 bookings are full.</div>
      <h1 className="mt-6 text-3xl font-bold">Hajj 2028 registration</h1>
      <p className="mt-1 text-ink/70">Packages follow the Ministry rules. No fee is paid online; our team will contact you.</p>
      {s?.content?.hajjText && <div className="card mt-4 whitespace-pre-line p-4 text-ink/80">{s.content.hajjText}</div>}
      <MultipartForm path="/me/hajj/register" fields={F} submit="Submit registration" done="Thank you. Your Hajj 2028 registration is received. Our team will contact you. Keep your acknowledgement slip." link={{ key: 'acknowledgement', label: 'Download acknowledgement (PDF)' }} />
    </div>
  );
}
