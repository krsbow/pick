'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { hashString } from '@/lib/random';
import type { Participant, RoomStatus } from '@/lib/types';

const TAG_TINTS = [
  'bg-white border-ginger',
  'bg-butter-light/70 border-butter',
  'bg-pine-light/80 border-pine/30',
  'bg-berry-light/70 border-berry/30',
];

interface Props {
  participants: Participant[];
  status: RoomStatus;
  myId?: string;
  activePickerId?: string;
  isOrganizer: boolean;
  onRemove?: (participant: Participant) => void;
}

export default function ParticipantTags({ participants, status, myId, activePickerId, isOrganizer, onRemove }: Props) {
  if (participants.length === 0) {
    return (
      <p className="text-center font-hand text-2xl text-cocoa/55">
        No slips in the bowl yet — be the first to drop one!
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-2.5">
      <AnimatePresence initial={false}>
        {participants.map((p) => {
          const h = hashString(p.id);
          const tilt = ((h % 7) - 3) * 0.9;
          const tint = TAG_TINTS[h % TAG_TINTS.length];
          const isMe = p.id === myId;
          const isActive = status === 'drawing' && p.id === activePickerId;
          const canRemove = status === 'lobby' && Boolean(onRemove) && (isMe || isOrganizer);

          return (
            <motion.div
              key={p.id}
              layout
              initial={{ scale: 0.6, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0, rotate: isActive ? 0 : tilt }}
              exit={{ scale: 0.5, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 20 }}
              className={`relative inline-flex items-center gap-1.5 rounded-2xl border-2 px-3.5 py-1.5 text-sm font-extrabold shadow-sm transition-shadow ${tint} ${
                isActive ? 'ring-4 ring-butter/80 shadow-md' : ''
              } ${p.has_picked && status !== 'lobby' ? 'opacity-65' : ''}`}
            >
              <span className="font-hand text-xl leading-none text-cocoa">{p.name}</span>
              {isMe && (
                <span className="rounded-full bg-pine px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-cream">
                  you
                </span>
              )}
              {isActive && (
                <span className="rounded-full bg-berry px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                  picking
                </span>
              )}
              {canRemove && (
                <button
                  type="button"
                  onClick={() => onRemove?.(p)}
                  title={isMe ? 'Take my slip back' : `Remove ${p.name}`}
                  aria-label={isMe ? 'Take my slip back' : `Remove ${p.name}`}
                  className="ml-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full text-xs text-cocoa/50 transition hover:bg-berry hover:text-white"
                >
                  ×
                </button>
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
