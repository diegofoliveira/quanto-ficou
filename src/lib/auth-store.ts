import { create } from 'zustand';
import type { Session } from '@supabase/supabase-js';

import { getSupabase, isSupabaseConfigured } from './supabase';

interface AuthState {
  session: Session | null;
  ready: boolean;
  /** chamar uma vez no arranque do app para restaurar a sessão e escutar mudanças */
  init: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ error?: string }>;
  signUp: (email: string, password: string, name: string) => Promise<{ error?: string; needsEmailConfirmation?: boolean }>;
  signOut: () => Promise<void>;
}

export const useAuth = create<AuthState>((set) => ({
  session: null,
  ready: false,

  init: async () => {
    if (!isSupabaseConfigured()) {
      set({ ready: true });
      return;
    }
    const supabase = getSupabase();
    if (!supabase) {
      set({ ready: true });
      return;
    }
    const { data } = await supabase.auth.getSession();
    set({ session: data.session ?? null, ready: true });
    supabase.auth.onAuthStateChange((_event, session) => {
      set({ session });
    });
  },

  signIn: async (email, password) => {
    const supabase = getSupabase();
    if (!supabase) return { error: 'Supabase não configurado (.env).' };
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    return error ? { error: error.message } : {};
  },

  signUp: async (email, password, name) => {
    const supabase = getSupabase();
    if (!supabase) return { error: 'Supabase não configurado (.env).' };
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { name: name.trim() } },
    });
    if (error) return { error: error.message };
    return { needsEmailConfirmation: !data.session && Boolean(data.user) };
  },

  signOut: async () => {
    const supabase = getSupabase();
    if (supabase) await supabase.auth.signOut();
    set({ session: null });
  },
}));
