import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { PaymentProfileForm } from '@/components/payment-profile-form';
import { Badge, Button, Card, ErrorBanner, Input, ScrollScreen, SectionTitle } from '@/components/ui';
import { useAuth } from '@/lib/auth-store';
import { formatBRL, formatPeriod } from '@/lib/format';
import { parseInvite, parseInviteToken, type InvitePayload } from '@/lib/invite';
import { defaultJoiningProfile, validateProfile, type PaymentProfile } from '@/lib/payments';
import { eventKindLabel } from '@/lib/types';
import { usePalette } from '@/lib/theme';
import { useQuantoFico } from '@/lib/store';
import { joinEventByCode, registerInviteCode } from '@/lib/sync';
import { isSupabaseConfigured } from '@/lib/supabase';

export default function JoinInviteScreen() {
  const { d } = useLocalSearchParams<{ d?: string | string[] }>();
  const incomingToken = Array.isArray(d) ? (d[0] ?? null) : (d ?? null);

  const palette = usePalette();
  const [pasted, setPasted] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [serverBusy, setServerBusy] = useState(false);

  const session = useAuth((s) => s.session);

  const importEvent = useQuantoFico((s) => s.importEvent);
  const participants = useQuantoFico((s) => s.participants);
  const addParticipant = useQuantoFico((s) => s.addParticipant);
  const updateParticipant = useQuantoFico((s) => s.updateParticipant);

  const [myName, setMyName] = useState('');
  const [myProfile, setMyProfile] = useState<PaymentProfile>(defaultJoiningProfile());

  const payload: InvitePayload | null = useMemo(() => {
    if (incomingToken) {
      const token = parseInviteToken(incomingToken);
      return token ? parseInvite(token) : null;
    }
    if (pasted.trim()) {
      return parseInvite(pasted);
    }
    return null;
  }, [incomingToken, pasted]);

  const invalidIncoming = Boolean(incomingToken) && payload === null;

  const totalOut = useMemo(
    () => (payload ? payload.a.reduce((sum, [, cents]) => sum + (cents ?? 0), 0) : 0),
    [payload],
  );

  const importNow = () => {
    if (!payload) {
      setError('Não entendi esse convite — verifique se copiou o texto/link inteiro.');
      return;
    }
    const trimmed = myName.trim();
    if (!trimmed) {
      setError('Informe seu nome para entrar.');
      return;
    }
    const profileError = validateProfile(myProfile);
    if (profileError) {
      setError(profileError);
      return;
    }
    const imported = importEvent(payload);
    const existing = participants.find(
      (participant) => participant.eventId === imported.id && participant.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (existing) {
      updateParticipant(existing.id, { name: trimmed, payment: myProfile });
    } else {
      const added = addParticipant(imported.id, trimmed);
      updateParticipant(added.id, { payment: myProfile });
    }
    router.replace(`/evento/${imported.id}`);
  };

  const isInviteCodeFormat = (value: string): boolean =>
    /^[A-HJ-NP-Z2-9]{6}$/.test(value.toUpperCase().trim());

  const joinServer = async (code: string) => {
    const trimmed = myName.trim();
    if (!trimmed) {
      setError('Informe seu nome para entrar.');
      return;
    }
    const profileError = validateProfile(myProfile);
    if (profileError) {
      setError(profileError);
      return;
    }
    setServerBusy(true);
    setError(null);
    const result = await joinEventByCode(code, trimmed, myProfile);
    setServerBusy(false);
    if (!result.ok) {
      setError(result.error ?? 'Falha ao entrar no evento.');
      return;
    }
    if (result.eventId) {
      router.replace(`/evento/${result.eventId}`);
    }
  };

  const onOpenInvite = () => {
    const candidate = pasted.trim();
    if (!candidate) return;
    if (isInviteCodeFormat(candidate)) {
      if (!isSupabaseConfigured() || !session) {
        setError('Códigos de evento precisam da conta conectada: abra "Conta e sincronização" e entre. (Ou peça o link completo do convite.)');
        return;
      }
      void joinServer(candidate);
      return;
    }
    importNow();
  };

  return (
    <ScrollScreen>
      <Stack.Screen options={{ title: 'Entrar por convite' }} />

      {!incomingToken ? (
        <Card>
          {error ? <ErrorBanner message={error} /> : null}
          <Input
            label="Convite (cole o link ou a mensagem inteira)"
            value={pasted}
            onChangeText={setPasted}
            placeholder="quanto-fico://convite?d=... ou o texto do WhatsApp"
            multiline
          />
          <View style={styles.buttonRow}>
            <Button label={serverBusy ? 'Entrando…' : 'Abrir convite'} onPress={onOpenInvite} disabled={serverBusy} />
          </View>
          <Text style={[styles.caption, { color: palette.mutedText }]}>
            Pode colar: o link completo do convite, a mensagem inteira, ou só o código (ex.: K9V6UQ — com a conta conectada).
          </Text>
        </Card>
      ) : null}

      {payload ? (
        <>
          <Card>
            <View style={styles.headerRow}>
              <View style={{ flexShrink: 1, gap: 2 }}>
                <Text style={[styles.eventName, { color: palette.text }]}>{payload.n}</Text>
                <Text style={[styles.caption, { color: palette.mutedText }]}>
                  {payload.ps.length} {payload.ps.length === 1 ? 'pessoa' : 'pessoas'} ·{' '}
                  {payload.a.length} {payload.a.length === 1 ? 'atividade' : 'atividades'}
                </Text>
              </View>
              <Badge tone="brand">{eventKindLabel({ id: '', name: payload.n, kind: payload.k, startDate: payload.s, endDate: payload.e, createdAt: '' })}</Badge>
            </View>
            {payload.s || payload.e ? (
              <Text style={[styles.caption, { color: palette.mutedText }]}>
                {formatPeriod(payload.s ?? null, payload.e ?? null)}
              </Text>
            ) : null}
            <Text style={[styles.caption, { color: palette.mutedText }]}>Total lançado: {formatBRL(totalOut)}</Text>
            <Text style={[styles.caption, { color: palette.mutedText }]}>Com: {payload.ps.join(', ')}</Text>
            <Text style={[styles.caption, { color: palette.mutedText }]}>
              ⚠️ Comprovantes (fotos) e pagamentos não vem no convite — só na sincronização (em breve).
            </Text>
          </Card>

          <Card>
            <SectionTitle>Você que está entrando</SectionTitle>
            <PaymentProfileForm
              name={myName}
              onNameChange={setMyName}
              nameLabel="Seu nome"
              profile={myProfile}
              onProfileChange={setMyProfile}
            />
            <Text style={[styles.caption, { color: palette.mutedText }]}>
              Se você já está na lista do convite, use o mesmo nome — assim você "assume" esse participante.
            </Text>
          </Card>

          <View style={styles.buttonRow}>
            <Button label="✅ Entrar no evento" onPress={importNow} />
            {!incomingToken ? (
              <Button label="Trocar convite" variant="ghost" onPress={() => setPasted('')} />
            ) : null}
          </View>
        </>
      ) : null}

      {invalidIncoming || error ? (
        <Card>
          <ErrorBanner
            message={invalidIncoming && !error ? 'Este link parece de convite, mas está incompleto. Peça para reenviar ou cole o texto inteiro.' : 'Não entendi esse convite — verifique se copiou o texto/link inteiro.'}
          />
        </Card>
      ) : null}
    </ScrollScreen>
  );
}

const styles = StyleSheet.create({
  buttonRow: { gap: 8 },
  caption: { fontSize: 13 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 6 },
  eventName: { fontSize: 20, fontWeight: '900' },
});
