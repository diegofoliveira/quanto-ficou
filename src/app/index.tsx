import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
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

  const confirmDelete = (eventId: string, name: string) => {
    Alert.alert('Excluir evento', `Excluir "${name}" e todas as atividades dele?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Excluir', style: 'destructive', onPress: () => deleteEvent(eventId) },
    ]);
  };

  return (
    <Screen>
      <View style={styles.wrap}>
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
                  onPress={() => router.push(`/evento/${event.id}`)}
                  onLongPress={() => confirmDelete(event.id, event.name)}
                >
                  <Card>
                    <View style={styles.cardHeader}>
                      <Text style={[styles.eventName, { color: palette.text }]}>{event.name}</Text>
                      <Badge tone="brand">{eventKindLabel(event)}</Badge>
                    </View>
                    {period ? <Text style={[styles.eventMeta, { color: palette.mutedText }]}>{period}</Text> : null}
                    <View style={styles.cardFooter}>
                      <Text style={[styles.eventMeta, { color: palette.mutedText }]}>
                        {members} {members === 1 ? 'participante' : 'participantes'}
                      </Text>
                      <Text style={[styles.eventTotal, { color: palette.primary }]}>{formatBRL(total)}</Text>
                    </View>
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
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  eventName: { fontSize: 18, fontWeight: '800', flexShrink: 1 },
  eventMeta: { fontSize: 13 },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  eventTotal: { fontSize: 16, fontWeight: '800' },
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
