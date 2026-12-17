import { describeRooms, type RoomChoice } from '@umrah/shared';

/** Room type and number of rooms, for rooming lists and reports. */
export function describeRoom(choice: RoomChoice | undefined | null): { type: string; rooms: number | string } {
  if (!choice) return { type: '—', rooms: '' };
  if (choice.kind === 'sharing') return { type: 'Sharing (beds)', rooms: '' };
  return { type: describeRooms(choice.rooms), rooms: choice.rooms.reduce((s, r) => s + r.count, 0) };
}
