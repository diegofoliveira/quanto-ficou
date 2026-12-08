import { useEffect, useMemo, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { Button, Card, EmptyState, ScrollScreen, SectionTitle } from '@/components/ui';
import { useAuth } from '@/lib/auth-store';
import { formatPeriod } from '@/lib/format';
import { buildInvite } from '@/lib/invite';
import { usePalette } from '@/lib/theme';
import { useQuantoFico } from '@/lib/store';
import { registerInviteCode } from '@/lib/sync';
import { isSupabaseConfigured } from '@/lib/supabase';

export default function InviteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const palette = usePalette();
  const events = useQuantoFico((s) => s.events);
  const allParticipants = useQuantoFico((s) => s.participants);
  const allActivities = useQuantoFico((s) => s.activities);

  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [serverCodeActive, setServerCodeActive] = useState(false);

  const session = useAuth((s) => s.session);

  const event = useMemo(() => events.find((checkEvent) => checkEvent.id === id), [events, id]);
  const participants = useMemo(() => allParticipants.filter((p) => p.eventId === id), [allParticipants, id]);
  const activities = useMemo(() => allActivities.filter((a) => a.eventId === id), [allActivities, id]);

  // registra o código no servidor para quem está logado (entrada em outro celular)
  useEffect(() => {
    if (!event || !isSupabaseConfigured() || !session) return;
    void registerInviteCode(event.id).then((result) => setServerCodeActive(result.ok));
  }, [event, session]);

  if (!event) {
    return (
      <ScrollScreen>
        <EmptyState icon="🤷" title="Evento não encontrado" message="Volte e tente de novo." />
        <Button variant="secondary" label="Voltar" onPress={() => router.back()} />
      </ScrollScreen>
    );
  }

  const invite = buildInvite(event, participants, activities);
  const period = formatPeriod(event.startDate, event.endDate);

  const copyLink = () => {
    void Clipboard.setStringAsync(invite.link);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const copyCode = () => {
    void Clipboard.setStringAsync(invite.code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const openWhatsApp = () => {
    void Linking.openURL(`https://wa.me/?text=${encodeURIComponent(invite.text)}`);
  };

  const openTelegram = () => {
    void Linking.openURL(
      `https://t.me/share/url?url=${encodeURIComponent(invite.link)}&text=${encodeURIComponent(
        `🎉 Você está convidado para o evento "${event.name}"! Abra o link no app Quanto Fico.`,
      )}`,
    );
  };

  const shareSystem = () => {
    void Share.share({ message: invite.text });
  };

  return (
    <ScrollScreen>
      <Stack.Screen options={{ title: 'Convidar' }} />

      <Card>
        <SectionTitle>Código do convite</SectionTitle>
        <Pressable onPress={copyCode} style={({ pressed }) => [styles.codeButton, { opacity: pressed ? 0.7 : 1 }]}>
          <Text style={[styles.codeText, { color: palette.primary }]}>{invite.code}</Text>
          <Text style={[styles.caption, { color: palette.mutedText }]}>{copiedCode ? 'código copiado ✓' : 'toque para copiar'}</Text>
        </Pressable>
        {serverCodeActive ? (
          <Text style={[styles.caption, { color: palette.success }]}>
            🌐 Código ativo no servidor — qualquer pessoa logada entra com ele em "Entrar por convite".
          </Text>
        ) : null}
      </Card>

      <Card>
        <SectionTitle>Link do convite</SectionTitle>
        <Pressable onPress={copyLink} style={({ pressed }) => [styles.linkBox, { backgroundColor: palette.background, opacity: pressed ? 0.7 : 1 }]}>
          <Text selectable style={[styles.linkText, { color: palette.text }]}>
            {invite.link}
          </Text>
        </Pressable>
        <Text style={[styles.caption, { color: palette.mutedText }]}>
          {copiedLink ? 'link copiado ✓ · ' : ''}
          quem abrir o link no app importa uma cópia do evento (com contas e saldos). Comprovantes ficam no seu aparelho
          {period ? ` · ${period}` : ''}
        </Text>
      </Card>

      <Card>
        <SectionTitle>Compartilhar</SectionTitle>
        <View style={styles.buttonColumn}>
          <Button label="💬 WhatsApp" onPress={openWhatsApp} />
          <Button label="✈️ Telegram" variant="secondary" onPress={openTelegram} />
          <Button label={copiedLink ? '📋 Link copiado — cole na conversa' : '📋 Copiar (Instagram e outros)'} variant="secondary" onPress={copyLink} />
          <Button label="📤 Compartilhar (sistema)" variant="ghost" onPress={shareSystem} />
        </View>
        <Text style={[styles.caption, { color: palette.mutedText }]}>
          Instagram: use "Copiar" e cole no direct — o app não aceita texto automático.
        </Text>
      </Card>
    </ScrollScreen>
  );
}

const styles = StyleSheet.create({
  codeButton: { alignItems: 'center', gap: 4, paddingVertical: 8 },
  codeText: { fontSize: 34, fontWeight: '900', letterSpacing: 4 },
  caption: { fontSize: 13 },
  linkBox: { borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
  linkText: { fontSize: 13, textAlignVertical: 'center' },
  buttonColumn: { gap: 8 },
});
