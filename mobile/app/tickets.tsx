import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { Ticket } from '@/lib/types';
import { TicketCard } from '@/components/cards';
import { Chips, Loading, P, Screen } from '@/components/ui';

export default function Tickets() {
  const [sectors, setSectors] = useState<string[]>([]);
  const [sector, setSector] = useState('');
  const [list, setList] = useState<Ticket[]>();
  const [nearest, setNearest] = useState(false);
  useEffect(() => { api<{ sectors: string[] }>('/tickets/sectors').then((r) => setSectors(r.sectors)).catch(() => {}); }, []);
  useEffect(() => {
    setList(undefined);
    api<{ tickets: Ticket[]; nearestDates?: boolean }>(`/tickets${sector ? `?sector=${sector}` : ''}`).then((r) => { setList(r.tickets); setNearest(!!r.nearestDates); }).catch(() => setList([]));
  }, [sector]);
  return (
    <Screen>
      <Chips value={sector} options={[['', 'All sectors'], ...sectors.map((x) => [x, x] as [string, string])]} onChange={setSector} />
      {nearest && <P small muted>No flights on that date; showing the nearest dates.</P>}
      {!list ? <Loading /> : list.map((t) => <TicketCard key={t._id} t={t} />)}
      {list && !list.length && <P muted>No group tickets right now.</P>}
    </Screen>
  );
}
