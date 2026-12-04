import { create } from 'zustand';
import { dataService } from '@/services/dataService';
import type { AppSettings, ProfileStats, UserProfile } from '@/types';

interface ProfileState {
  profile: UserProfile | null;
  settings: AppSettings | null;
  stats: ProfileStats | null;
  loaded: boolean;
  load: () => Promise<void>;
  refreshStats: () => Promise<void>;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
}

export const useProfileStore = create<ProfileState>((set, get) => ({
  profile: null,
  settings: null,
  stats: null,
  loaded: false,
  load: async () => {
    if (get().loaded) return;
    const [profile, settings, stats] = await Promise.all([
      dataService.getProfile(),
      dataService.getSettings(),
      dataService.getStats(),
    ]);
    set({ profile, settings, stats, loaded: true });
  },
  refreshStats: async () => {
    set({ stats: await dataService.getStats() });
  },
  updateProfile: async (patch) => {
    const profile = await dataService.updateProfile(patch);
    set({ profile });
  },
  updateSettings: async (patch) => {
    const settings = await dataService.updateSettings(patch);
    set({ settings });
  },
}));
