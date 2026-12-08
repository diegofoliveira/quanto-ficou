import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Badge, Card, EmptyState, Screen, SectionTitle } from '@/components/ui';
import { formatBRL, formatPeriod } from '@/lib/format';
import { usePalette } from '@/lib/theme';
import { useQuantoFico } from '@/lib/store';
import { eventKindLabel } from '@/lib/types';

export default function EventsScreen() {
  const palette = usePalette();
  const events = useQuantoFico((s) => s.events);
  const participants = useQuantoFico((s) => s.participants);
  const activities = useQuantoFico((s) => s.activities);
  const deleteEvent = useQuantoFico((s) => s.deleteEvent);

  // exclusão inline (confirmação dentro da tela, sem diálogo nativo)
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const openEvent = (eventId: string) => {
    setPendingDeleteId(null);
    router.push(`/evento/${eventId}`);
  };

  return (
    <Screen>
      <View style={styles.wrap}>
        <Pressable onPress={() => router.push('/convite')} style={[styles.inviteRow, { backgroundColor: palette.chip }]}>
          <Text style={{ color: palette.primary, fontWeight: '700', fontSize: 14 }}>🔗 Entrar em evento por convite</Text>
        </Pressable>
        <Pressable onPress={() => router.push('/conta')} style={[styles.inviteRow, { backgroundColor: palette.chip }]}>
          <Text style={{ color: palette.primary, fontWeight: '700', fontSize: 14 }}>👤 Conta e sincronização</Text>
        </Pressable>
        {events.length === 0 ? (
          <EmptyState
            icon="🧳"
            title="Nenhum evento ainda"
            message="Crie um evento (viagem, festa, saída...) e comece a dividir as contas com todo mundo."
          />
        ) : (
          <>
            <SectionTitle>{`Seus eventos (${events.length})`}</SectionTitle>
            {events.map((event) => {
              const members = participants.filter((p) => p.eventId === event.id).length;
              const total = activities
                .filter((a) => a.eventId === event.id)
                .reduce((sum, a) => sum + a.amountCents, 0);
              const period = formatPeriod(event.startDate, event.endDate);
              return (
                <Pressable
                  key={event.id}
                  onPress={() => openEvent(event.id)}
                  onLongPress={() => setPendingDeleteId(event.id)}
                >
                  <Card>
                    <View style={styles.cardHeader}>
                      <Text style={[styles.eventName, { color: palette.text }]}>{event.name}</Text>
                      <Badge tone="brand">{eventKindLabel(event)}</Badge>
                    </View>
                    {period ? <Text style={[styles.eventMeta, { color: palette.mutedText }]}>{period}</Text> : null}
                    {event.finalizedAt ? <Badge tone="positive">✅ finalizado</Badge> : null}
                    <View style={styles.cardFooter}>
                      <Text style={[styles.eventMeta, { color: palette.mutedText }]}>
                        {members} {members === 1 ? 'participante' : 'participantes'}
                      </Text>
                      <Text style={[styles.eventTotal, { color: palette.primary }]}>{formatBRL(total)}</Text>
                    </View>
                    {pendingDeleteId === event.id ? (
                      <View style={styles.confirmRow}>
                        <Text style={[styles.confirmText, { color: palette.danger }]}>Excluir o evento e tudo dentro dele?</Text>
                        <Pressable
                          onPress={() => deleteEvent(event.id)}
                          style={[styles.pill, { backgroundColor: palette.danger }]}
                        >
                          <Text style={[styles.pillLabel, { color: '#FFFFFF' }]}>Excluir</Text>
                        </Pressable>
                        <Pressable onPress={() => setPendingDeleteId(null)} style={[styles.pill, { backgroundColor: palette.chip }]}>
                          <Text style={[styles.pillLabel, { color: palette.primary }]}>Cancelar</Text>
                        </Pressable>
                      </View>
                    ) : null}
                  </Card>
                </Pressable>
              );
            })}
          </>
        )}
      </View>

      <Pressable
        onPress={() => router.push('/evento/novo')}
        style={({ pressed }) => [styles.fab, { backgroundColor: palette.primary, opacity: pressed ? 0.8 : 1 }]}
      >
        <Text style={[styles.fabLabel, { color: palette.primaryText }]}>＋</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 16, gap: 12, paddingBottom: 110 },
  inviteRow: { alignItems: 'center', paddingVertical: 8, borderRadius: 12 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  eventName: { fontSize: 18, fontWeight: '800', flexShrink: 1 },
  eventMeta: { fontSize: 13 },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  eventTotal: { fontSize: 16, fontWeight: '800' },
  confirmRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 6 },
  confirmText: { fontSize: 13, fontWeight: '600', flexShrink: 1 },
  pill: { borderRadius: 999, paddingVertical: 6, paddingHorizontal: 14 },
  pillLabel: { fontSize: 13, fontWeight: '700' },
  fab: {
    position: 'absolute',
    right: 24,
    bottom: 34,
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  fabLabel: { fontSize: 30, fontWeight: '600', marginTop: -2 },
});
