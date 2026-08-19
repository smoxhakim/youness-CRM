import { SignOutButton } from './sign-out-button';

export function AppHeader({ name, subtitle }: { name: string; subtitle: string }) {
  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate font-semibold leading-tight text-slate-900">{name}</p>
          <p className="truncate text-xs text-slate-500">{subtitle}</p>
        </div>
        <SignOutButton />
      </div>
    </header>
  );
}
