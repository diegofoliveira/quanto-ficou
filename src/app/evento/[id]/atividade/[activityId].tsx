import { useMemo, useState } from 'react';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { ActivityForm } from '@/components/activity-form';
import { Badge, Button, Card, Divider, EmptyState, ScrollScreen, SectionTitle } from '@/components/ui';
import { formatBRL } from '@/lib/format';
import { usePalette } from '@/lib/theme';
import { useQuantoFico } from '@/lib/store';
import { allocateShares } from '@/lib/split';

export default function ActivityDetailScreen() {
  const { id, activityId } = useLocalSearchParams<{ id: string; activityId: string }>();
  const palette = usePalette();
  const [editing, setEditing] = useState(false);
  // confirmação dentro da tela (o diálogo nativo falhou em silêncio em alguns aparelhos)
  const [confirming, setConfirming] = useState(false);

  const events = useQuantoFico((s) => s.events);
  const allParticipants = useQuantoFico((s) => s.participants);
  const allActivities = useQuantoFico((s) => s.activities);
  const deleteActivity = useQuantoFico((s) => s.deleteActivity);

  const event = useMemo(() => events.find((checkEvent) => checkEvent.id === id), [events, id]);
  const activity = useMemo(() => allActivities.find((checkActivity) => checkActivity.id === activityId), [allActivities, activityId]);
  const participants = useMemo(
    () => allParticipants.filter((participant) => participant.eventId === id),
    [allParticipants, id],
  );
  const nameById = useMemo(() => new Map(allParticipants.map((p) => [p.id, p.name])), [allParticipants]);

  if (!event || !activity) {
    return (
      <ScrollScreen>
        <EmptyState icon="🤷" title="Atividade não encontrada" message="Ela pode ter sido excluída." />
        <Button variant="secondary" label="Voltar" onPress={() => router.back()} />
      </ScrollScreen>
    );
  }

  const paidByName = nameById.get(activity.paidByParticipantId) ?? 'Desconhecido';
  const splitNames = activity.splitWithParticipantIds.map((participantId) => nameById.get(participantId) ?? 'Desconhecido');
  const shares = allocateShares(activity.amountCents, activity.splitWithParticipantIds.length);
  const registeredAt = new Date(activity.date).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const performDelete = () => {
    deleteActivity(activity.id);
    router.back();
  };

  if (editing) {
    return (
      <ScrollScreen>
        <Stack.Screen options={{ title: 'Editar atividade' }} />
        <ActivityForm eventId={event.id} participants={participants} activity={activity} onDone={() => setEditing(false)} />
      </ScrollScreen>
    );
  }

  return (
    <ScrollScreen>
      <Stack.Screen options={{ title: activity.title }} />

      <Card>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: palette.text, flexShrink: 1 }]}>{activity.title}</Text>
        </View>
        <Text style={[styles.amount, { color: palette.text }]}>{formatBRL(activity.amountCents)}</Text>
        <Text style={[styles.caption, { color: palette.mutedText }]}>Registrada em {registeredAt}</Text>
      </Card>

      <Card>
        <SectionTitle>Divisão</SectionTitle>
        <View style={styles.row}>
          <Text style={[styles.label, { color: palette.mutedText }]}>Pagou</Text>
          <Text style={[styles.value, { color: palette.text }]}>{paidByName}</Text>
        </View>
        <Divider />
        <View style={styles.row}>
          <Text style={[styles.label, { color: palette.mutedText }]}>Divide entre</Text>
          <View style={styles.namesWrap}>
            {splitNames.map((name) => (
              <Badge key={name} tone="neutral">
                {name}
              </Badge>
            ))}
          </View>
        </View>
        <Divider />
        <View style={styles.row}>
          <Text style={[styles.label, { color: palette.mutedText }]}>Para cada</Text>
          <Text style={[styles.value, { color: palette.primary }]}>{formatBRL(shares[0] ?? 0)}</Text>
        </View>
      </Card>

      <Card>
        <SectionTitle>Comprovantes ({activity.receiptUris.length})</SectionTitle>
        {activity.receiptUris.length === 0 ? (
          <Text style={[styles.caption, { color: palette.mutedText }]}>Sem fotos anexadas.</Text>
        ) : (
          <View style={styles.thumbRow}>
            {activity.receiptUris.map((uri) => (
              <Image key={uri} source={{ uri }} style={styles.thumb} contentFit="cover" />
            ))}
          </View>
        )}
      </Card>

      {confirming ? (
        <View style={[styles.confirmBox, { backgroundColor: palette.dangerSoft, borderColor: palette.danger }]}>
          <Text style={[styles.confirmText, { color: palette.danger }]}>
            Excluir "{activity.title}"? Os comprovantes dela também serão apagados.
          </Text>
          <View style={styles.actions}>
            <Button label="Cancelar" variant="secondary" onPress={() => setConfirming(false)} />
            <Button label="Excluir de vez" variant="danger" onPress={performDelete} />
          </View>
        </View>
      ) : (
        <View style={styles.actions}>
          <Button label="Editar" variant="secondary" onPress={() => setEditing(true)} />
          <Button label="Excluir" variant="danger" onPress={() => setConfirming(true)} />
        </View>
      )}
    </ScrollScreen>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 18, fontWeight: '800' },
  amount: { fontSize: 30, fontWeight: '900' },
  caption: { fontSize: 13 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingVertical: 8, flexWrap: 'wrap' },
  label: { fontSize: 14 },
  value: { fontSize: 15, fontWeight: '700' },
  namesWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end' },
  thumbRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  thumb: { width: 96, height: 96, borderRadius: 12 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  confirmBox: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 10 },
  confirmText: { fontSize: 14, fontWeight: '600' },
});
