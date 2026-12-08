import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { Button, Card, Divider, EmptyState, ErrorBanner, Input, ScrollScreen, SectionTitle } from '@/components/ui';
import { showAlert } from '@/lib/alert';
import { describeProfile } from '@/lib/payments';
import { usePalette } from '@/lib/theme';
import { useQuantoFico } from '@/lib/store';

export default function ParticipantsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const palette = usePalette();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const events = useQuantoFico((s) => s.events);
  const allParticipants = useQuantoFico((s) => s.participants);
  const allActivities = useQuantoFico((s) => s.activities);
  const allPayments = useQuantoFico((s) => s.payments);
  const addParticipant = useQuantoFico((s) => s.addParticipant);
  const removeParticipant = useQuantoFico((s) => s.removeParticipant);

  const event = useMemo(() => events.find((e) => e.id === id), [events, id]);
  const participants = useMemo(() => allParticipants.filter((p) => p.eventId === id), [allParticipants, id]);
  const activities = useMemo(() => allActivities.filter((a) => a.eventId === id), [allActivities, id]);
  const payments = useMemo(() => allPayments.filter((p) => p.eventId === id), [allPayments, id]);

  if (!event) {
    return (
      <ScrollScreen>
        <EmptyState icon="🤷" title="Evento não encontrado" message="Volte e tente de novo." />
      </ScrollScreen>
    );
  }

  const add = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Escreva um nome.');
      return;
    }
    const duplicate = participants.some((p) => p.name.toLowerCase() === trimmed.toLowerCase());
    if (duplicate) {
      setError('Esse nome já está na lista.');
      return;
    }
    addParticipant(event.id, trimmed);
    setName('');
    setError(null);
  };

  const confirmRemove = (participantId: string, participantName: string) => {
    const referenceCount =
      activities.filter(
        (a) => a.paidByParticipantId === participantId || a.splitWithParticipantIds.includes(participantId),
      ).length +
      payments.filter((p) => p.fromParticipantId === participantId || p.toParticipantId === participantId).length;
    if (referenceCount > 0) {
      showAlert(
        'Não dá para remover',
        `${participantName} aparece em ${referenceCount} lançamentos (atividades e/ou pagamentos). Exclua ou corrija esses registros primeiro.`,
      );
      return;
    }
    showAlert('Remover participante', `Remover ${participantName}?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Remover', style: 'destructive', onPress: () => removeParticipant(participantId) },
    ]);
  };

  return (
    <ScrollScreen>
      <Stack.Screen options={{ title: 'Participantes' }} />

      <Card>
        <Input label="Novo participante" value={name} onChangeText={setName} placeholder="Nome (ex.: Ana)" />
        {error ? <ErrorBanner message={error} /> : null}
        <Button label="Adicionar" onPress={add} />
      </Card>

      <Card>
        <SectionTitle>{`No evento (${participants.length})`}</SectionTitle>
        {participants.length === 0 ? (
          <Text style={[styles.caption, { color: palette.mutedText }]}>Sem participantes ainda.</Text>
        ) : (
          participants.map((participant, index) => (
            <View key={participant.id}>
              {index > 0 ? <Divider /> : null}
              <View style={styles.row}>
                <Pressable
                  onPress={() => router.push(`/evento/${id}/perfil?p=${participant.id}`)}
                  style={({ pressed }) => [styles.nameArea, pressed ? { opacity: 0.6 } : undefined]}
                >
                  <Text style={[styles.name, { color: palette.text }]}>{participant.name}</Text>
                  <Text style={[styles.caption, { color: palette.mutedText }]} numberOfLines={1}>
                    {describeProfile(participant.payment) ?? 'toque para configurar como recebe 📱'}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => confirmRemove(participant.id, participant.name)}
                  hitSlop={12}
                  style={({ pressed }) => [styles.remove, { opacity: pressed ? 0.4 : 1 }]}
                >
                  <Text style={{ color: palette.danger, fontWeight: '800', fontSize: 18 }}>✕</Text>
                </Pressable>
              </View>
            </View>
          ))
        )}
      </Card>
    </ScrollScreen>
  );
}

const styles = StyleSheet.create({
  caption: { fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, gap: 8 },
  nameArea: { flexShrink: 1, gap: 2 },
  name: { fontSize: 16, fontWeight: '600' },
  remove: { paddingHorizontal: 10, paddingVertical: 4 },
});
