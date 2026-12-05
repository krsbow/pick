export type Mode = 'name' | 'wishlist' | 'hints';
export type RoomStatus = 'lobby' | 'drawing' | 'done';

export interface Room {
  id: string;
  name: string;
  mode: Mode;
  status: RoomStatus;
  turn_order: string[];
  current_turn: number;
  created_at: string;
}

export interface Participant {
  id: string;
  name: string;
  has_picked: boolean;
}

export interface RoomState {
  room: Room;
  participants: Participant[];
}

export interface Recipient {
  name: string;
  details: string | null;
}

export interface JoinResult {
  participant_id: string;
  token: string;
  participant: Participant;
}

export const MODE_LABELS: Record<Mode, { title: string; blurb: string; field?: string; placeholder?: string }> = {
  name: { title: 'Simple Name Only', blurb: 'Just names on slips — pure surprise.' },
  wishlist: {
    title: 'Name + Wishlist',
    blurb: 'Everyone jots down a few things they’d love.',
    field: 'My wishlist',
    placeholder: 'dubai chewy cookie, something pink, hoodie',
  },
  hints: {
    title: 'Name + Hints / Clues',
    blurb: 'Drop playful hints about what you like.',
    field: 'Little hints about me',
    placeholder: 'I’m always cold, I collect mugs…',
  },
};
