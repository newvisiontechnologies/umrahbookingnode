/**
 * Room options for any group size (spec: Website pages → Hotels → Room options).
 * The same rules apply to hotel-only booking, Umrah packages and the calculator.
 */

export interface HotelRoomConfig {
  /** Beds per sharing room (usually 5). Null when the hotel has Sharing switched off. */
  sharingPersons: number | null;
  /** Whole-room sizes the hotel sells, e.g. [2, 3, 4] or [2, 3, 4, 5]. */
  roomSizes: number[];
}

export interface RoomCount {
  size: number;
  count: number;
}

export type RoomChoice = { kind: 'sharing' } | { kind: 'rooms'; rooms: RoomCount[] };

export interface RoomOption {
  choice: RoomChoice;
  label: string;
  totalRooms: number;
  beds: number;
}

const ROOM_NAMES: Record<number, string> = { 2: 'Double', 3: 'Triple', 4: 'Quad', 5: '5-bed' };

export function roomName(size: number): string {
  return ROOM_NAMES[size] ?? `${size}-bed`;
}

export function describeRooms(rooms: RoomCount[]): string {
  return rooms
    .filter((r) => r.count > 0)
    .sort((a, b) => b.size - a.size)
    .map((r) => (r.count === 1 ? roomName(r.size) : `${r.count} × ${roomName(r.size)}`))
    .join(' + ');
}

/** Every multiset of room sizes whose beds add up exactly to n. */
function exactMixes(n: number, sizes: number[]): number[][] {
  const sorted = [...new Set(sizes)].filter((s) => s > 0).sort((a, b) => b - a);
  const out: number[][] = [];
  const walk = (left: number, start: number, acc: number[]) => {
    if (left === 0) {
      out.push([...acc]);
      return;
    }
    for (let i = start; i < sorted.length; i++) {
      const s = sorted[i]!;
      if (s <= left) {
        acc.push(s);
        walk(left - s, i, acc);
        acc.pop();
      }
    }
  };
  walk(n, 0, []);
  return out;
}

function toCounts(mix: number[]): RoomCount[] {
  const m = new Map<number, number>();
  for (const s of mix) m.set(s, (m.get(s) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[0] - a[0]).map(([size, count]) => ({ size, count }));
}

export const MAX_GROUP_SIZE = 200;

/**
 * Options for a group of `persons` (everyone who needs a bed: adults and
 * children with a bed). Sharing first when switched on, then full-room mixes
 * that fit exactly, fewest rooms first, up to `maxMixes`.
 */
export function roomOptions(persons: number, hotel: HotelRoomConfig, maxMixes = 5): RoomOption[] {
  if (!Number.isInteger(persons) || persons < 1) return [];
  if (persons > MAX_GROUP_SIZE) throw new Error(`Group too large (max ${MAX_GROUP_SIZE})`);
  const options: RoomOption[] = [];

  if (hotel.sharingPersons) {
    options.push({ choice: { kind: 'sharing' }, label: `Sharing (${persons} ${persons === 1 ? 'bed' : 'beds'})`, totalRooms: 0, beds: persons });
  }

  if (persons === 1) {
    // One person alone gets one Sharing bed or a full Double room.
    const smallest = Math.min(...hotel.roomSizes.filter((s) => s >= 2), Infinity);
    if (Number.isFinite(smallest)) {
      const rooms = [{ size: smallest, count: 1 }];
      options.push({ choice: { kind: 'rooms', rooms }, label: `${describeRooms(rooms)} (full room)`, totalRooms: 1, beds: smallest });
    }
    return options;
  }

  const mixes = exactMixes(persons, hotel.roomSizes)
    .sort((a, b) => a.length - b.length || b[0]! - a[0]!)
    .slice(0, maxMixes);
  for (const mix of mixes) {
    const rooms = toCounts(mix);
    options.push({
      choice: { kind: 'rooms', rooms },
      label: mix.length === 1 ? `${describeRooms(rooms)} (full room)` : describeRooms(rooms),
      totalRooms: mix.length,
      beds: persons,
    });
  }
  return options;
}

/** "Choose rooms myself": allowed only when every person has a bed. */
export function checkCustomRooms(persons: number, rooms: RoomCount[], hotel: HotelRoomConfig) {
  const bad = rooms.find((r) => !hotel.roomSizes.includes(r.size));
  const beds = rooms.reduce((s, r) => s + r.size * r.count, 0);
  const totalRooms = rooms.reduce((s, r) => s + r.count, 0);
  return {
    beds,
    totalRooms,
    ok: !bad && beds >= persons && totalRooms > 0,
    error: bad ? `${roomName(bad.size)} rooms are not offered by this hotel` : beds < persons ? `${persons - beds} more bed(s) needed` : undefined,
  };
}

/** Hotel cost for the whole group for one night, in SAR. */
export function choiceNightCost(choice: RoomChoice, persons: number, fullRoomSar: number, hotel: HotelRoomConfig): number {
  if (choice.kind === 'sharing') {
    if (!hotel.sharingPersons) throw new Error('Sharing is switched off for this hotel');
    return (persons * fullRoomSar) / hotel.sharingPersons;
  }
  const rooms = choice.rooms.reduce((s, r) => s + r.count, 0);
  return rooms * fullRoomSar;
}

/** Hotel cost for the whole group over every night of a stay, in SAR. */
export function choiceStayCost(choice: RoomChoice, persons: number, nightRates: number[], hotel: HotelRoomConfig): number {
  return nightRates.reduce((s, r) => s + choiceNightCost(choice, persons, r, hotel), 0);
}
