import { Form, type FormField } from '@/components/Form';
import { H1, P, Screen } from '@/components/ui';

const F: FormField[] = [
  { name: 'agencyName', label: 'Agency name', required: true },
  { name: 'ownerName', label: 'Owner name', required: true },
  { name: 'cnic', label: 'CNIC', type: 'number', required: true },
  { name: 'phone', label: 'Mobile (login)', type: 'tel', required: true },
  { name: 'email', label: 'Email', type: 'email' },
  { name: 'city', label: 'City', required: true },
  { name: 'officeAddress', label: 'Office address', required: true },
  { name: 'licenceNo', label: 'Licence number', required: true },
  { name: 'ntn', label: 'NTN (optional)' },
  { name: 'logo', label: 'Agency logo', type: 'file' },
  { name: 'documents', label: 'Documents', type: 'pdf' },
  { name: 'password', label: 'Login password (8+ characters)', type: 'password', required: true },
];

export default function B2B() {
  return (
    <Screen>
      <H1>Register your agency</H1>
      <P muted>Approved agents see agent prices on every package, hotel and ticket, book for their customers and track their ledger.</P>
      <Form path="/me/agents/register" fields={F} submit="Register my agency" done="Thank you. Our team will review your documents and send your login details by WhatsApp, SMS and email." />
    </Screen>
  );
}
