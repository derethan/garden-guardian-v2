import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'bg-emerald-500 text-emerald-950 hover:bg-emerald-400 font-semibold shadow-sm',
  secondary: 'bg-surface-elevated text-fg hover:bg-border-subtle border border-border-subtle',
  outline: 'border border-border-subtle bg-transparent text-fg hover:bg-surface-elevated',
  ghost: 'bg-transparent text-fg-muted hover:text-fg hover:bg-surface-elevated',
  danger: 'bg-rose-600 text-white hover:bg-rose-500 font-semibold',
};

const buttonSizes: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3 text-xs rounded-lg',
  md: 'min-h-11 px-4 text-sm rounded-xl',
  lg: 'min-h-12 px-5 text-base rounded-xl',
  icon: 'h-11 w-11 rounded-xl',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  className,
  variant = 'primary',
  size = 'md',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
        buttonVariants[variant],
        buttonSizes[size],
        className,
      )}
      {...props}
    />
  );
}

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-border-subtle bg-surface p-4 shadow-sm',
        className,
      )}
      {...props}
    />
  );
}

type BadgeTone = 'neutral' | 'emerald' | 'amber' | 'sky' | 'rose' | 'violet';

const badgeTones: Record<BadgeTone, string> = {
  neutral: 'bg-surface-elevated text-fg-muted border-border-subtle',
  emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  amber: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  sky: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  rose: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  violet: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
};

export function Badge({
  className,
  tone = 'neutral',
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize',
        badgeTones[tone],
        className,
      )}
      {...props}
    />
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'w-full min-h-11 rounded-xl border border-border-subtle bg-bg px-3.5 py-2 text-sm text-fg placeholder:text-fg-muted/70 focus:border-emerald-500 focus:outline-none',
        className,
      )}
      {...props}
    />
  );
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'w-full min-h-11 rounded-xl border border-border-subtle bg-bg px-3.5 py-2 text-sm text-fg focus:border-emerald-500 focus:outline-none',
        className,
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        'w-full rounded-xl border border-border-subtle bg-bg px-3.5 py-2.5 text-sm text-fg placeholder:text-fg-muted/70 focus:border-emerald-500 focus:outline-none',
        className,
      )}
      {...props}
    />
  );
}

export function verdictTone(verdict: string): BadgeTone {
  switch (verdict) {
    case 'keeper':
      return 'emerald';
    case 'mother':
      return 'violet';
    case 'cull':
      return 'rose';
    default:
      return 'amber';
  }
}

export function stageTone(stage: string): BadgeTone {
  switch (stage) {
    case 'flower':
      return 'violet';
    case 'veg':
      return 'emerald';
    case 'clone':
    case 'germination':
      return 'sky';
    case 'dry':
    case 'cure':
      return 'amber';
    default:
      return 'neutral';
  }
}
