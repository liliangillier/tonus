import type { ReactNode } from 'react';
import { MenusIcon, ProgressIcon, TodayIcon, TrainingIcon } from './icons';

export type Tab = 'today' | 'menus' | 'training' | 'progress';

const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: 'today', label: 'Aujourd’hui', icon: <TodayIcon /> },
  { id: 'menus', label: 'Menus', icon: <MenusIcon /> },
  { id: 'training', label: 'Entraînement', icon: <TrainingIcon /> },
  { id: 'progress', label: 'Progrès', icon: <ProgressIcon /> },
];

export function TabBar({ current, onChange }: { current: Tab; onChange: (tab: Tab) => void }) {
  return (
    <nav className="tabbar" aria-label="Navigation principale">
      {TABS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          aria-current={tab.id === current ? 'page' : undefined}
          onClick={() => onChange(tab.id)}
        >
          {tab.icon}
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
