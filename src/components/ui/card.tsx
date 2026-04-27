import type { PropsWithChildren } from 'react';

type CardProps = PropsWithChildren<{
  title?: string;
  description?: string;
  className?: string;
  tone?: 'default' | 'highlight' | 'warning';
}>;

export function Card({
  title,
  description,
  className = '',
  tone = 'default',
  children,
}: CardProps) {
  const toneClass =
    tone === 'highlight' ? 'highlight-surface' : tone === 'warning' ? 'warning-surface' : 'surface';

  return (
    <section className={`${toneClass} p-5 ${className}`}>
      {title ? <h2 className="m-0 text-base font-semibold tracking-[0.01em] text-ink">{title}</h2> : null}
      {description ? <p className="mb-4 mt-1.5 text-sm leading-6 text-muted">{description}</p> : null}
      {children}
    </section>
  );
}
