import type { ButtonHTMLAttributes, PropsWithChildren } from 'react';

type ButtonProps = PropsWithChildren<
  ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary' | 'ghost';
  }
>;

export function Button({
  children,
  className = '',
  variant = 'primary',
  ...props
}: ButtonProps) {
  const variants = {
    primary:
      'border border-transparent bg-[linear-gradient(135deg,#72DFC5_0%,#7EBEF6_100%)] text-[#103946] shadow-[0_10px_24px_rgba(88,176,183,0.28)] hover:brightness-105 hover:-translate-y-[1px]',
    secondary:
      'border border-line bg-white/94 text-ink shadow-[0_6px_18px_rgba(67,136,146,0.11)] hover:bg-[#f3fbff] hover:-translate-y-[1px]',
    ghost: 'bg-transparent text-muted hover:bg-white/74',
  };

  return (
    <button
      className={`inline-flex items-center justify-center rounded-[12px] px-4 py-2 text-sm font-semibold transition duration-200 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none disabled:translate-y-0 ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
