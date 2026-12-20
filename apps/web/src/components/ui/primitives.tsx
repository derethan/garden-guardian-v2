import type {
  ButtonHTMLAttributes,
  HTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { AlertCircle, AlertTriangle, Info } from 'lucide-react';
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

export function Input({
  className,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { error?: boolean }) {
  return (
    <input
      aria-invalid={error || undefined}
      className={cn(
        'w-full min-h-11 rounded-xl border bg-bg px-3.5 py-2 text-sm text-fg placeholder:text-fg-muted/70 focus:outline-none transition',
        error
          ? 'border-rose-500/80 ring-1 ring-rose-500/30 focus:border-rose-400'
          : 'border-border-subtle focus:border-emerald-500',
        className,
      )}
      {...props}
    />
  );
}

export function Select({
  className,
  error,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { error?: boolean }) {
  return (
    <select
      aria-invalid={error || undefined}
      className={cn(
        'w-full min-h-11 rounded-xl border bg-bg px-3.5 py-2 text-sm text-fg focus:outline-none transition',
        error
          ? 'border-rose-500/80 ring-1 ring-rose-500/30 focus:border-rose-400'
          : 'border-border-subtle focus:border-emerald-500',
        className,
      )}
      {...props}
    />
  );
}

export function Textarea({
  className,
  error,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { error?: boolean }) {
  return (
    <textarea
      aria-invalid={error || undefined}
      className={cn(
        'w-full rounded-xl border bg-bg px-3.5 py-2.5 text-sm text-fg placeholder:text-fg-muted/70 focus:outline-none transition',
        error
          ? 'border-rose-500/80 ring-1 ring-rose-500/30 focus:border-rose-400'
          : 'border-border-subtle focus:border-emerald-500',
        className,
      )}
      {...props}
    />
  );
}

export function FormField({
  label,
  htmlFor,
  required,
  error,
  helperText,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  error?: string;
  helperText?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label
        htmlFor={htmlFor}
        className={cn(
          'block text-xs font-medium',
          error ? 'text-rose-300' : 'text-fg-muted',
        )}
      >
        {label}
        {required ? <span className="ml-0.5 text-rose-400" aria-hidden="true">*</span> : null}
      </label>
      {children}
      {error ? (
        <p role="alert" className="flex items-center gap-1 text-xs text-rose-300">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      ) : helperText ? (
        <p className="text-[11px] text-fg-muted/85">{helperText}</p>
      ) : null}
    </div>
  );
}

export function FormAlert({
  tone = 'error',
  title,
  message,
  className,
}: {
  tone?: 'error' | 'warning' | 'info';
  title?: string;
  message: string;
  className?: string;
}) {
  const styles = {
    error: 'border-rose-500/40 bg-rose-950/35 text-rose-200',
    warning: 'border-amber-500/40 bg-amber-950/35 text-amber-200',
    info: 'border-sky-500/40 bg-sky-950/35 text-sky-200',
  }[tone];

  const Icon = tone === 'error' ? AlertCircle : tone === 'warning' ? AlertTriangle : Info;

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs', styles, className)}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="space-y-0.5">
        {title ? <div className="font-semibold">{title}</div> : null}
        <div>{message}</div>
      </div>
    </div>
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
