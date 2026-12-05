import { Suspense } from 'react';
import RoomClient from '@/components/RoomClient';

export default async function RoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center font-hand text-3xl text-pine">
          Opening the room…
        </div>
      }
    >
      <RoomClient roomId={id} />
    </Suspense>
  );
}
