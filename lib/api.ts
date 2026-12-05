import { getSupabase } from './supabase';
import type { JoinResult, Mode, Recipient, RoomState } from './types';

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await getSupabase().rpc(fn, args);
  if (error) {
    const msg = error.message || 'Something went wrong';
    if (/Failed to fetch|NetworkError/i.test(msg)) throw new Error('Can’t reach the bowl — check your connection');
    throw new Error(msg);
  }
  return data as T;
}

export const api = {
  createRoom: async (input: { name: string; budget: string; eventDate: string; mode: Mode }) => {
    let res: Response;
    try {
      res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
    } catch {
      throw new Error('Can’t reach the bowl — check your connection');
    }
    const payload = (await res.json().catch(() => ({}))) as {
      room_id?: string;
      organizer_token?: string;
      error?: string;
    };
    if (!res.ok || !payload.room_id || !payload.organizer_token) {
      throw new Error(payload.error || 'Couldn’t create the bowl. Try again?');
    }
    return { room_id: payload.room_id, organizer_token: payload.organizer_token };
  },

  getRoomState: (roomId: string) => rpc<RoomState | null>('get_room_state', { p_room_id: roomId }),

  joinRoom: (roomId: string, name: string, details: string | null) =>
    rpc<JoinResult>('join_room', { p_room_id: roomId, p_name: name, p_details: details }),

  removeParticipant: (roomId: string, participantId: string, token: string) =>
    rpc<RoomState>('remove_participant', { p_room_id: roomId, p_participant_id: participantId, p_token: token }),

  shakeBowl: (roomId: string, organizerToken: string) =>
    rpc<RoomState>('shake_bowl', { p_room_id: roomId, p_organizer_token: organizerToken }),

  pickSlip: (roomId: string, participantId: string, token: string) =>
    rpc<{ recipient: Recipient; state: RoomState }>('pick_slip', {
      p_room_id: roomId,
      p_participant_id: participantId,
      p_token: token,
    }),

  mySlip: (roomId: string, participantId: string, token: string) =>
    rpc<Recipient | null>('my_slip', { p_room_id: roomId, p_participant_id: participantId, p_token: token }),

  skipTurn: (roomId: string, organizerToken: string) =>
    rpc<RoomState>('skip_turn', { p_room_id: roomId, p_organizer_token: organizerToken }),
};
