import { SignOutButton } from './sign-out-button';
import { ThemeToggle } from './theme-toggle';

export function AppHeader({ name, subtitle }: { name: string; subtitle: string }) {
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-surface-deep shadow-card">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate font-cond text-[15px] font-bold uppercase leading-tight tracking-[.06em] text-ink">
            {name}
          </p>
          <p className="mt-0.5 truncate text-[10px] uppercase tracking-[.1em] text-muted">
            {subtitle}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <ThemeToggle />
          <SignOutButton />
        </div>
      </div>
    </header>
  );
}
