import { Monitor, Moon, Sun } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useTheme, type ThemePreference } from '../../lib/ThemeContext';
import { Button } from './primitives';

export function ThemeQuickToggle({ className }: { className?: string }) {
  const { resolvedTheme, toggleTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';
  const label = isDark ? 'Switch to light theme' : 'Switch to dark theme';

  return (
    <Button
      size="icon"
      variant="ghost"
      className={cn('h-9 w-9', className)}
      aria-label={label}
      title={label}
      onClick={toggleTheme}
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-amber-300" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4 text-fg-muted" aria-hidden="true" />
      )}
    </Button>
  );
}

const OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  Icon: typeof Monitor;
}> = [
  { value: 'system', label: 'System', Icon: Monitor },
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
];

export function ThemeSegmentedControl({ className }: { className?: string }) {
  const { preference, systemTheme, setPreference } = useTheme();

  return (
    <div
      role="radiogroup"
      aria-label="Theme preference"
      className={cn(
        'grid grid-cols-3 gap-1.5 rounded-xl border border-border-subtle bg-input-bg p-1 dark:shadow-[inset_0_1px_2px_rgba(0,0,0,0.45)]',
        className,
      )}
    >
      {OPTIONS.map(({ value, label, Icon }) => {
        const selected = preference === value;
        const sublabel =
          value === 'system'
            ? systemTheme === 'light'
              ? 'Light'
              : 'Dark'
            : null;

        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => setPreference(value)}
            className={cn(
              'flex flex-col items-center justify-center gap-1 rounded-lg px-2.5 py-2 text-xs font-medium transition cursor-pointer',
              selected
                ? 'bg-brand text-brand-fg shadow-sm'
                : 'text-fg-muted hover:bg-surface-elevated hover:text-fg',
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            <span>{label}</span>
            {sublabel ? (
              <span
                className={cn(
                  'text-[10px] font-normal',
                  selected ? 'opacity-90' : 'text-fg-muted',
                )}
              >
                ({sublabel})
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
