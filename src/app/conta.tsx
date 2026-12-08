import { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { router, Stack } from 'expo-router';

import { Button, Card, ErrorBanner, Input, ScrollScreen, SectionTitle } from '@/components/ui';
import { useAuth } from '@/lib/auth-store';
import { isSupabaseConfigured } from '@/lib/supabase';
import { runSync, type SyncResult } from '@/lib/sync';
import { useQuantoFico } from '@/lib/store';
import { usePalette } from '@/lib/theme';

export default function AccountScreen() {
  const palette = usePalette();
  const session = useAuth((s) => s.session);
  const ready = useAuth((s) => s.ready);
  const signIn = useAuth((s) => s.signIn);
  const signUp = useAuth((s) => s.signUp);
  const signOut = useAuth((s) => s.signOut);

  const lastSyncAt = useQuantoFico((s) => s.lastSyncAt);

  const [mode, setMode] = useState<'entrar' | 'criar'>('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void useAuth.getState().init();
  }, []);

  const configured = isSupabaseConfigured();

  const submitAuth = async () => {
    setNotice(null);
    setBusy(true);
    if (mode === 'entrar') {
      const result = await signIn(email, password);
      setBusy(false);
      if (result.error) {
        setNotice(`Erro: ${result.error}`);
        return;
      }
      setNotice('Conta conectada! Sincronizando…');
      const syncResult: SyncResult = await runSync();
      setNotice(
        syncResult.ok
          ? `Sincronizado: ${syncResult.pushed ?? 0} evento(s) enviados, ${syncResult.pulled ?? 0} linha(s) recebidas.`
          : `Login ok, mas o sync falhou: ${syncResult.error}`,
      );
      return;
    }
    const result = await signUp(email, password, name);
    setBusy(false);
    if (result.error) {
      setNotice(`Erro: ${result.error}`);
      return;
    }
    if (result.needsEmailConfirmation) {
      setNotice('Conta criada! Confirme o e-mail (caixa de entrada) e depois entre.');
    }
  };

  const sync = async () => {
    setNotice(null);
    setBusy(true);
    const result: SyncResult = await runSync();
    setBusy(false);
    if (!result.ok) {
      setNotice(`Erro: ${result.error}`);
      return;
    }
    setNotice(
      `Sincronizado: ${result.pushed ?? 0} evento(s) atualizado(s), ${result.deleted ?? 0} exclusão(ões), ${result.pulled ?? 0} linha(s) recebida(s).`,
    );
  };

  const lastSyncText = lastSyncAt
    ? new Date(lastSyncAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    : 'nunca';

  return (
    <ScrollScreen>
      <Stack.Screen options={{ title: 'Conta e sincronização' }} />

      {!configured ? (
        <Card>
          <SectionTitle>Conecte o Supabase</SectionTitle>
          <Text style={[styles.text, { color: palette.text }]}>
            Para usar contas e sincronizar entre celulares, você precisa de um projeto Supabase (gratuito):
          </Text>
          <Text style={[styles.text, { color: palette.text }]}>
            {'1. Crie a conta em supabase.com e um novo projeto.\n2. SQL Editor → cole o conteúdo de supabase/schema.sql → Run.\n3. Project Settings → API → copie URL e anon key.\n4. Preencha o arquivo .env do projeto e reinicie o dev server.'}
          </Text>
          <Button label="Abrir supabase.com" variant="secondary" onPress={() => void Linking.openURL('https://supabase.com')} />
        </Card>
      ) : null}

      {configured && ready && !session ? (
        <Card>
          <SectionTitle>{mode === 'entrar' ? 'Entrar' : 'Criar conta'}</SectionTitle>
          {notice ? <ErrorBanner message={notice} /> : null}
          {mode === 'criar' ? (
            <Input label="Seu nome" value={name} onChangeText={setName} placeholder="ex.: Ana" />
          ) : null}
          <Input label="E-mail" value={email} onChangeText={setEmail} placeholder="voce@email.com" />
          <Input label="Senha" value={password} onChangeText={setPassword} placeholder="••••••••" secure />
          <View style={styles.buttonRow}>
            <Button label={busy ? 'Aguarde…' : mode === 'entrar' ? 'Entrar' : 'Criar conta'} onPress={() => void submitAuth()} disabled={busy} />
            <Button
              label={mode === 'entrar' ? 'Ainda não tenho conta' : 'Já tenho conta'}
              variant="ghost"
              onPress={() => setMode(mode === 'entrar' ? 'criar' : 'entrar')}
            />
          </View>
        </Card>
      ) : null}

      {configured && session ? (
        <Card>
          <SectionTitle>Conta</SectionTitle>
          <Text style={[styles.text, { color: palette.text }]}>Logado como: {session.user.email ?? session.user.id}</Text>
          <Button label={busy ? 'Sincronizando…' : '🔄 Sincronizar agora'} onPress={() => void sync()} disabled={busy} />
          <Button label="Sair da conta" variant="ghost" small onPress={() => void signOut()} />
          <Text style={[styles.caption, { color: palette.mutedText }]}>Último sync: {lastSyncText}</Text>
        </Card>
      ) : null}

      <Card>
        <SectionTitle>Como funciona</SectionTitle>
        <Text style={[styles.text, { color: palette.text }]}>
          O app continua funcionando offline: tudo é salvo no aparelho. Quando você está logado,
          "Sincronizar agora" envia o que mudou e traz as atualizações dos outros participantes
          do evento (quem editou por último vence). Em breve: sincronização automática ao vivo.
        </Text>
      </Card>

      <Button label="Voltar" variant="secondary" small onPress={() => router.back()} />
    </ScrollScreen>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 14, lineHeight: 20 },
  caption: { fontSize: 12 },
  buttonRow: { gap: 8 },
});
