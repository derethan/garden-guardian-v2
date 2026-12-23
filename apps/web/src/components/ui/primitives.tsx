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
  primary:
    'bg-brand text-brand-fg hover:bg-brand-strong font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_1px_2px_rgba(0,0,0,0.2)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_4px_14px_-4px_rgba(24,134,36,0.55)]',
  secondary:
    'bg-surface-elevated text-fg hover:bg-border-subtle/80 border border-border-subtle dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]',
  outline:
    'border border-border-subtle bg-transparent text-fg hover:bg-surface-elevated hover:border-fg-muted/40',
  ghost: 'bg-transparent text-fg-muted hover:text-fg hover:bg-surface-elevated',
  danger:
    'bg-rose-600 text-white hover:bg-rose-500 font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]',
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
        'inline-flex items-center justify-center gap-2 transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/70 focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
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
        'rounded-2xl border border-border-subtle bg-surface p-4 shadow-sm dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_10px_28px_-14px_rgba(0,0,0,0.75)]',
        className,
      )}
      {...props}
    />
  );
}

type BadgeTone = 'neutral' | 'emerald' | 'amber' | 'sky' | 'rose' | 'violet';

const badgeTones: Record<BadgeTone, string> = {
  neutral: 'bg-surface-elevated text-fg-muted border-border-subtle',
  emerald: 'bg-brand-subtle text-brand-text border-brand-border',
  amber:
    'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  sky: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
  rose: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  violet:
    'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30',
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
        'w-full min-h-11 rounded-xl border bg-input-bg px-3.5 py-2 text-sm text-fg placeholder:text-fg-muted/70 dark:shadow-[inset_0_1px_2px_rgba(0,0,0,0.45)] focus:outline-none focus:ring-2 transition',
        error
          ? 'border-rose-500/80 ring-1 ring-rose-500/30 focus:border-rose-500 focus:ring-rose-500/25 dark:focus:border-rose-400'
          : 'border-border-subtle hover:border-fg-muted/50 focus:border-brand focus:ring-brand/25',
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
        'w-full min-h-11 rounded-xl border bg-input-bg px-3.5 py-2 text-sm text-fg dark:shadow-[inset_0_1px_2px_rgba(0,0,0,0.45)] focus:outline-none focus:ring-2 transition',
        error
          ? 'border-rose-500/80 ring-1 ring-rose-500/30 focus:border-rose-500 focus:ring-rose-500/25 dark:focus:border-rose-400'
          : 'border-border-subtle hover:border-fg-muted/50 focus:border-brand focus:ring-brand/25',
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
        'w-full rounded-xl border bg-input-bg px-3.5 py-2.5 text-sm text-fg placeholder:text-fg-muted/70 dark:shadow-[inset_0_1px_2px_rgba(0,0,0,0.45)] focus:outline-none focus:ring-2 transition',
        error
          ? 'border-rose-500/80 ring-1 ring-rose-500/30 focus:border-rose-500 focus:ring-rose-500/25 dark:focus:border-rose-400'
          : 'border-border-subtle hover:border-fg-muted/50 focus:border-brand focus:ring-brand/25',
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
          error ? 'text-rose-700 dark:text-rose-300' : 'text-fg-muted',
        )}
      >
        {label}
        {required ? <span className="ml-0.5 text-rose-600 dark:text-rose-400" aria-hidden="true">*</span> : null}
      </label>
      {children}
      {error ? (
        <p role="alert" className="flex items-center gap-1 text-xs text-rose-700 dark:text-rose-300">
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
    error:
      'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/40 dark:bg-rose-950/35 dark:text-rose-200',
    warning:
      'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/35 dark:text-amber-200',
    info:
      'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-500/40 dark:bg-sky-950/35 dark:text-sky-200',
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

export function EmptyState({
  icon,
  title,
  description,
  action,
  compact = false,
  className,
}: {
  icon: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  return (
    <Card
      className={cn(
        'flex flex-col items-center justify-center text-center',
        compact ? 'px-4 py-7' : 'px-6 py-12',
        className,
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          'flex items-center justify-center rounded-2xl border border-brand-border/80 bg-brand-subtle text-brand-text shadow-xs',
          compact ? 'mb-3 h-11 w-11' : 'mb-4 h-14 w-14',
        )}
      >
        {icon}
      </div>
      <h3 className={cn('font-semibold text-fg', compact ? 'text-sm' : 'text-base')}>{title}</h3>
      {description ? (
        <p className="mt-1 max-w-sm text-xs leading-relaxed text-fg-muted">{description}</p>
      ) : null}
      {action ? (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">{action}</div>
      ) : null}
    </Card>
  );
}

export function verdictTone(verdict: string): BadgeTone {
  switch (verdict) {
    case 'keeper':
      return 'emerald';
    case 'cull':
      return 'rose';
    default:
      return 'amber';
  }
}

export function roleTone(role: string): BadgeTone {
  switch (role) {
    case 'mother':
      return 'violet';
    case 'production':
      return 'emerald';
    case 'hunt':
      return 'sky';
    case 'backup':
      return 'amber';
    default:
      return 'neutral';
  }
}

export interface GenerationVisuals {
  badgeTone: BadgeTone;
  railBorderClass: string;
  cardAccentClass: string;
  cardTitleClass: string;
  compactTitleClass: string;
  label: string;
}

export function getGenerationVisuals(generation: number): GenerationVisuals {
  if (generation <= 0) {
    return {
      badgeTone: 'emerald',
      railBorderClass: 'border-l-emerald-500/70 dark:border-l-emerald-400/60',
      cardAccentClass: 'border-l-[3px] border-l-emerald-500/70 dark:border-l-emerald-400/60',
      cardTitleClass: 'text-base font-bold',
      compactTitleClass: 'text-sm font-bold',
      label: 'Gen 0',
    };
  }
  if (generation === 1) {
    return {
      badgeTone: 'sky',
      railBorderClass: 'border-l-sky-500/70 dark:border-l-sky-400/60',
      cardAccentClass: 'border-l-[3px] border-l-sky-500/70 dark:border-l-sky-400/60',
      cardTitleClass: 'text-[15px] font-semibold',
      compactTitleClass: 'text-sm font-semibold',
      label: 'Gen 1',
    };
  }
  if (generation === 2) {
    return {
      badgeTone: 'violet',
      railBorderClass: 'border-l-violet-500/70 dark:border-l-violet-400/60',
      cardAccentClass: 'border-l-[3px] border-l-violet-500/70 dark:border-l-violet-400/60',
      cardTitleClass: 'text-sm font-semibold',
      compactTitleClass: 'text-[13px] font-medium',
      label: 'Gen 2',
    };
  }
  return {
    badgeTone: 'amber',
    railBorderClass: 'border-l-amber-500/70 dark:border-l-amber-400/60',
    cardAccentClass: 'border-l-[3px] border-l-amber-500/70 dark:border-l-amber-400/60',
    cardTitleClass: 'text-sm font-medium',
    compactTitleClass: 'text-[13px] font-medium',
    label: `Gen ${generation}`,
  };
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
