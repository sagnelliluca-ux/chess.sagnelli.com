import { Outlet } from 'react-router-dom';
import { useEffect } from 'react';
import { Sidebar } from './Sidebar';
import { useProfileStore } from '@/stores/profileStore';
import { useEngineStatus } from '@/features/engine/useEngineStatus';

export function AppLayout() {
  const loadProfile = useProfileStore((s) => s.load);

  // Boot: hydrate the local profile/settings from the backend once.
  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  // Keep a single engine status subscription alive for the whole app.
  useEngineStatus();

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-bg">
      <Sidebar />
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Outlet />
      </main>
    </div>
  );
}
