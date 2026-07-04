import { create } from 'zustand';

interface DashboardState {
  cache: Record<string, any>;
  setCache: (key: string, data: any) => void;
  clearCache: () => void;
}

export const useDashboardStore = create<DashboardState>((set) => ({
  cache: {},
  setCache: (key, data) => set((state) => ({ cache: { ...state.cache, [key]: data } })),
  clearCache: () => set({ cache: {} }),
}));
