import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

interface ThemeToggleProps {
  className?: string;
  compact?: boolean;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ className = '', compact = false }) => {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  const surface =
    'border border-[var(--ab-border)] bg-[var(--ab-surface-subtle)] shadow-[inset_0_1px_0_var(--ab-hairline)]';

  if (compact) {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? 'Switch to Light mode' : 'Switch to Dark mode'}
        title={isDark ? 'Switch to Light mode' : 'Switch to Dark mode'}
        className={`relative inline-flex items-center justify-center p-2 rounded-xl transition-all duration-200 text-amber-600 dark:text-amber-300 hover:bg-[var(--ab-surface)] ${surface} ${className}`}
      >
        {isDark ? <Sun className="w-4 h-4 transition-transform hover:rotate-45" /> : <Moon className="w-4 h-4 transition-transform hover:-rotate-12" />}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to Light mode' : 'Switch to Dark mode'}
      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 group text-[var(--ab-text-secondary)] hover:text-[var(--ab-text)] hover:bg-[var(--ab-surface)] ${surface} ${className}`}
    >
      <span className="flex items-center gap-2.5">
        <span
          className={`grid h-7 w-7 place-items-center rounded-lg transition-transform group-hover:scale-105 bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-300`}
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </span>
        <span className="font-medium">{isDark ? 'Light Mode' : 'Dark Mode'}</span>
      </span>
      <span
        className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full border bg-[var(--ab-pill-bg)] text-[var(--ab-text-muted)]"
        style={{ borderColor: 'var(--ab-pill-border)' }}
      >
        {isDark ? 'Dark' : 'Light'}
      </span>
    </button>
  );
};
