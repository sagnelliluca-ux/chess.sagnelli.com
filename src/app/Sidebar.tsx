import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/cn';
import { t } from '@/i18n';
import { useUIStore } from '@/stores/uiStore';
import { Tooltip } from '@/components/ui';
import {
  IconPlay,
  IconAnalysis,
  IconReview,
  IconTraining,
  IconStats,
  IconLibrary,
  IconSettings,
  IconSun,
  IconMoon,
} from '@/components/icons';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
}

export function Sidebar() {
  const tr = t();
  const collapsed = useUIStore((s) => s.sidebarCollapsed);
  const theme = useUIStore((s) => s.theme);
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const toggleSidebar = useUIStore((s) => s.toggleSidebar);

  const items: NavItem[] = [
    { to: '/play', label: tr.nav.play, icon: IconPlay },
    { to: '/analysis', label: tr.nav.analysis, icon: IconAnalysis },
    { to: '/review', label: tr.nav.review, icon: IconReview },
    { to: '/training', label: tr.nav.training, icon: IconTraining },
    { to: '/statistics', label: tr.nav.statistics, icon: IconStats },
    { to: '/library', label: tr.nav.library, icon: IconLibrary },
    { to: '/settings', label: tr.nav.settings, icon: IconSettings },
  ];

  return (
    <aside
      className={cn(
        'flex h-full shrink-0 flex-col border-r border-border bg-surface transition-[width] duration-200',
        collapsed ? 'w-16' : 'w-sidebar',
      )}
    >
      {/* Brand */}
      <div className="flex h-16 items-center gap-2.5 px-4 drag-region">
        <BrandMark />
        {!collapsed && (
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-fg">{tr.app.name}</p>
            <p className="truncate text-[11px] text-fg-subtle">{tr.app.tagline}</p>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-2 scrollbar-none">
        {items.map((item) => {
          const link = (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors',
                  collapsed && 'justify-center px-0',
                  isActive
                    ? 'bg-brand-muted text-brand'
                    : 'text-fg-muted hover:bg-surface-2 hover:text-fg',
                )
              }
            >
              <item.icon size={20} />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
          return collapsed ? (
            <Tooltip key={item.to} content={item.label} side="right">
              {link}
            </Tooltip>
          ) : (
            link
          );
        })}
      </nav>

      {/* Footer controls */}
      <div className="space-y-1 border-t border-border px-2.5 py-2">
        <button
          onClick={toggleTheme}
          className={cn(
            'flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg',
            collapsed && 'justify-center px-0',
          )}
        >
          {theme === 'dark' ? <IconSun size={20} /> : <IconMoon size={20} />}
          {!collapsed && <span>{theme === 'dark' ? 'Tema claro' : 'Tema oscuro'}</span>}
        </button>
        <button
          onClick={toggleSidebar}
          className={cn(
            'flex w-full items-center gap-3 rounded-md px-3 py-2 text-xs font-medium text-fg-subtle transition-colors hover:bg-surface-2 hover:text-fg',
            collapsed && 'justify-center px-0',
          )}
        >
          <span className="inline-block w-5 text-center">{collapsed ? '»' : '«'}</span>
          {!collapsed && <span>Contraer</span>}
        </button>
      </div>
    </aside>
  );
}

/** Original brand mark: a stylized knight silhouette in a rounded tile. */
function BrandMark() {
  return (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-brand text-brand-fg">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        <path d="M8 20h9v-1.5c0-.8-.5-1.3-1.2-1.6-2-.8-3.3-1.7-3.3-4 0-.6.1-1 .4-1.7l-1.6 1.1-1 2-2-1 1.4-2.3c.8-1.3 1.7-2.4 3.4-3.1L14 6l-.8-1.2L14.6 3l1.2 1.6c2.3.8 3.7 2.8 3.9 5.6.1 1.6 0 3.6 0 5.4 0 2.3.3 3.1 1.3 4.4H8Z" />
        <path d="M7 21.5h11a.5.5 0 0 1 .5.5v.5h-12V22a.5.5 0 0 1 .5-.5Z" />
      </svg>
    </div>
  );
}
