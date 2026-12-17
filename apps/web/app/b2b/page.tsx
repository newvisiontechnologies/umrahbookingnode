import type { Metadata } from 'next';
import { MultipartForm, type Field } from '@/components/MultipartForm';
export const metadata: Metadata = { title: 'B2B for Travel Agents' };
const F: Field[] = [
  { name: 'agencyName', label: 'Agency name', required: true },
  { name: 'ownerName', label: 'Owner name', required: true },
  { name: 'cnic', label: 'CNIC', required: true },
  { name: 'phone', label: 'Mobile (login)', type: 'tel', required: true },
  { name: 'email', label: 'Email', type: 'email' },
  { name: 'city', label: 'City', required: true },
  { name: 'officeAddress', label: 'Office address', required: true, span: true },
  { name: 'licenceNo', label: 'Licence number', required: true },
  { name: 'ntn', label: 'NTN (optional)' },
  { name: 'logo', label: 'Agency logo', type: 'file', accept: 'image/*' },
  { name: 'documents', label: 'Documents', type: 'file', accept: 'image/*,application/pdf' },
  { name: 'password', label: 'Login password (8+ characters)', type: 'password', required: true, span: true },
];
export default function B2B() {
  return (
    <div className="container-x py-8">
      <h1 className="text-3xl font-bold">B2B for travel agents</h1>
      <p className="mt-2 max-w-2xl text-ink/70">Approved agents see the same packages, hotels and tickets at agent prices, book for their own customers, and get their agency logo on vouchers. Payment is made before each booking is confirmed.</p>
      <MultipartForm path="/me/agents/register" fields={F} submit="Register my agency" done="Thank you. Our team will review your documents and send your login details by WhatsApp, SMS and email." />
    </div>
  );
}
