import { ThemeProvider, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { useAuth } from '@/lib/auth-store';
import { navThemeFor, palettes } from '@/lib/theme';
import { isSupabaseConfigured } from '@/lib/supabase';
import { runSync } from '@/lib/sync';
import { useQuantoFico } from '@/lib/store';

export default function RootLayout() {
  const scheme = useColorScheme();
  const mode = scheme === 'dark' ? 'dark' : 'light';
  const nav = navThemeFor(mode);
  const palette = palettes[mode];

  const sessionUserId = useAuth((s) => (s.ready ? (s.session?.user.id ?? null) : null));
  const pendingCount = useQuantoFico((s) => s.dirtyEvents.length + s.pendingDeletes.length);

  useEffect(() => {
    void useAuth.getState().init();
  }, []);

  // sincroniza assim que a pessoa entra na conta
  useEffect(() => {
    if (sessionUserId) void runSync();
  }, [sessionUserId]);

  // e também quando surgem alterações locais pendentes (com pequeno delay)
  useEffect(() => {
    if (!sessionUserId || !isSupabaseConfigured() || pendingCount === 0) return;
    const timer = setTimeout(() => {
      void runSync();
    }, 2500);
    return () => clearTimeout(timer);
  }, [sessionUserId, pendingCount]);

  return (
    <ThemeProvider value={nav}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: palette.card },
          headerTintColor: palette.primary,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: nav.colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'Quanto Fico' }} />
        <Stack.Screen name="evento/novo" options={{ title: 'Novo evento' }} />
        <Stack.Screen name="evento/[id]/convite" options={{ title: 'Convidar' }} />
        <Stack.Screen name="convite" options={{ title: 'Entrar por convite' }} />
        <Stack.Screen name="conta" options={{ title: 'Conta e sincronização' }} />
        <Stack.Screen name="evento/[id]" options={{ title: 'Evento' }} />
        <Stack.Screen name="evento/[id]/participantes" options={{ title: 'Participantes' }} />
        <Stack.Screen name="evento/[id]/perfil" options={{ title: 'Perfil de pagamento' }} />
        <Stack.Screen name="evento/[id]/relatorio" options={{ title: 'Relatório' }} />
        <Stack.Screen name="evento/[id]/extrato" options={{ title: 'Extrato' }} />
        <Stack.Screen name="evento/[id]/pagamento" options={{ title: 'Registrar pagamento' }} />
        <Stack.Screen name="evento/[id]/atividade/nova" options={{ title: 'Nova atividade' }} />
        <Stack.Screen name="evento/[id]/atividade/[activityId]" options={{ title: 'Atividade' }} />
      </Stack>
    </ThemeProvider>
  );
}
