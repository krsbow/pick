import type { Recipient } from './types';

/** Everything pick! remembers about you for one room — stored only in this browser. */
export interface RoomSession {
  organizerToken?: string;
  participantId?: string;
  participantToken?: string;
  myName?: string;
  recipient?: Recipient;
}

const key = (roomId: string) => `pick:room:${roomId}`;

export function loadSession(roomId: string): RoomSession {
  if (typeof window === 'undefined') return {};
  try {
    return JSON.parse(window.localStorage.getItem(key(roomId)) || '{}') as RoomSession;
  } catch {
    return {};
  }
}

export function saveSession(roomId: string, patch: Partial<RoomSession>): RoomSession {
  const next = { ...loadSession(roomId), ...patch };
  for (const k of Object.keys(next) as (keyof RoomSession)[]) {
    if (next[k] === undefined) delete next[k];
  }
  try {
    window.localStorage.setItem(key(roomId), JSON.stringify(next));
  } catch {
    /* private mode — keep in memory only */
  }
  return next;
}

export function clearParticipant(roomId: string): RoomSession {
  return saveSession(roomId, { participantId: undefined, participantToken: undefined, myName: undefined, recipient: undefined });
}
