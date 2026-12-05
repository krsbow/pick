import Link from 'next/link';

export default function Logo({ size = 'md', href = '/' }: { size?: 'sm' | 'md' | 'xl'; href?: string | null }) {
  const cls = {
    sm: 'text-3xl',
    md: 'text-4xl',
    xl: 'text-7xl sm:text-8xl',
  }[size];
  const inner = (
    <span className={`font-display relative inline-flex items-baseline font-black leading-none tracking-tight text-pine ${cls}`}>
      pick
      <span className="inline-block origin-bottom -rotate-6 text-berry">!</span>
      <span aria-hidden className="twinkle absolute -right-4 -top-2 text-[0.35em] text-butter">
        ✦
      </span>
    </span>
  );
  if (!href) return inner;
  return (
    <Link href={href} aria-label="pick! home" className="inline-block transition-transform hover:-rotate-2 hover:scale-105">
      {inner}
    </Link>
  );
}
