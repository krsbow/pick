import Link from 'next/link';

export default function SetupBanner() {
  return (
    <div className="card dotted mx-auto max-w-xl bg-butter-light/70 text-left">
      <div className="flex items-start gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-pine">Connect Supabase to go live</h2>
          <p className="mt-1 text-sm font-semibold text-cocoa/80">
            Copy <code className="rounded bg-white/80 px-1.5 py-0.5 text-xs">.env.example</code> to{' '}
            <code className="rounded bg-white/80 px-1.5 py-0.5 text-xs">.env.local</code>, add your{' '}
            <code className="rounded bg-white/80 px-1.5 py-0.5 text-xs">NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
            <code className="rounded bg-white/80 px-1.5 py-0.5 text-xs">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, and run{' '}
            <code className="rounded bg-white/80 px-1.5 py-0.5 text-xs">supabase/schema.sql</code> in the Supabase SQL Editor.
          </p>
          <div className="mt-3">
            <Link href="/" className="text-xs font-extrabold text-berry underline underline-offset-4">
              ← Back to home preview
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
