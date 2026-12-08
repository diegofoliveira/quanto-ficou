import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { Badge, Button, Card, Divider, EmptyState, ScrollScreen, SectionTitle } from '@/components/ui';
import { formatBRL } from '@/lib/format';
import { usePalette } from '@/lib/theme';
import { useQuantoFico } from '@/lib/store';
import { computeBalances, computeSettlements } from '@/lib/split';

export default function EventDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const palette = usePalette();
  const events = useQuantoFico((s) => s.events);
  const allParticipants = useQuantoFico((s) => s.participants);
  const allActivities = useQuantoFico((s) => s.activities);
  const finalizeEvent = useQuantoFico((s) => s.finalizeEvent);

  // confirmação inline para finalizar o evento
  const [confirmingFinalize, setConfirmingFinalize] = useState(false);

  const event = useMemo(() => events.find((e) => e.id === id), [events, id]);
  const participants = useMemo(() => allParticipants.filter((p) => p.eventId === id), [allParticipants, id]);
  const activities = useMemo(() => allActivities.filter((a) => a.eventId === id), [allActivities, id]);
  const balances = useMemo(() => computeBalances(participants, activities), [participants, activities]);
  const settlements = useMemo(() => computeSettlements(balances), [balances]);
  const nameById = useMemo(() => new Map(participants.map((p) => [p.id, p.name])), [participants]);

  const nameOf = (participantId: string): string => nameById.get(participantId) ?? '?';

  if (!event) {
    return (
      <ScrollScreen>
        <EmptyState icon="🤷" title="Evento não encontrado" message="Ele pode ter sido excluído. Volte e tente de novo." />
        <Button variant="secondary" label="Voltar" onPress={() => router.back()} />
      </ScrollScreen>
    );
  }

  const total = activities.reduce((sum, a) => sum + a.amountCents, 0);

  const performFinalize = () => {
    finalizeEvent(event.id);
    setConfirmingFinalize(false);
    router.push(`/evento/${id}/relatorio`);
  };

  return (
    <ScrollScreen>
      <Stack.Screen options={{ title: event.name }} />

      <Card>
        <SectionTitle>Resumo</SectionTitle>
        <Text style={[styles.total, { color: palette.text }]}>{formatBRL(total)}</Text>
        <Text style={[styles.caption, { color: palette.mutedText }]}>
          {activities.length} {activities.length === 1 ? 'atividade' : 'atividades'} ·{' '}
          {participants.length} {participants.length === 1 ? 'participante' : 'participantes'}
        </Text>
        {event.finalizedAt ? (
          <Text style={[styles.finalizedNote, { color: palette.success }]}>✅ Evento finalizado — lançamentos bloqueados</Text>
        ) : null}
        <View style={styles.rowButtons}>
          {!event.finalizedAt ? (
            <>
              <Button label="＋ Atividade" small onPress={() => router.push(`/evento/${id}/atividade/nova`)} />
              <Button label="Participantes" variant="secondary" small onPress={() => router.push(`/evento/${id}/participantes`)} />
            </>
          ) : null}
          <Button label="Relatório" variant="secondary" small onPress={() => router.push(`/evento/${id}/relatorio`)} />
          <Button label="Extrato" variant="secondary" small onPress={() => router.push(`/evento/${id}/extrato`)} />
          <Button label="Convidar" variant="secondary" small onPress={() => router.push(`/evento/${id}/convite`)} />
        </View>
      </Card>

      <Card>
        <SectionTitle>Saldos</SectionTitle>
        {participants.length === 0 ? (
          <Text style={[styles.caption, { color: palette.mutedText }]}>Adicione participantes para começar a dividir.</Text>
        ) : (
          balances.map((balance, index) => (
            <View key={balance.participantId}>
              {index > 0 ? <Divider /> : null}
              <View style={styles.balanceRow}>
                <View style={{ flexShrink: 1 }}>
                  <Text style={[styles.balanceName, { color: palette.text }]}>{balance.name}</Text>
                  <Text style={[styles.caption, { color: palette.mutedText }]}>
                    pagou {formatBRL(balance.paidCents)} · consome {formatBRL(balance.shareCents)}
                  </Text>
                </View>
                {balance.netCents > 0 ? (
                  <Badge tone="positive">{`a receber ${formatBRL(balance.netCents)}`}</Badge>
                ) : balance.netCents < 0 ? (
                  <Badge tone="negative">{`deve ${formatBRL(-balance.netCents)}`}</Badge>
                ) : (
                  <Badge tone="neutral">em dia</Badge>
                )}
              </View>
            </View>
          ))
        )}
      </Card>

      {participants.length > 1 ? (
        <Card>
          <SectionTitle>Acerto sugerido</SectionTitle>
          {settlements.length === 0 ? (
            <Text style={[styles.caption, { color: palette.mutedText }]}>Tudo em dia 🎉</Text>
          ) : (
            settlements.map((settlement, index) => (
              <Text key={`${settlement.fromId}-${settlement.toId}-${index}`} style={[styles.settlement, { color: palette.text }]}>
                {nameOf(settlement.fromId)} paga {formatBRL(settlement.amountCents)} para {nameOf(settlement.toId)}
              </Text>
            ))
          )}
        </Card>
      ) : null}

      <Card>
        <SectionTitle>Atividades</SectionTitle>
        {activities.length === 0 ? (
          <Text style={[styles.caption, { color: palette.mutedText }]}>Nenhuma atividade ainda. Toque em "＋ Atividade" para lançar a primeira conta.</Text>
        ) : (
          activities.map((activity, index) => (
            <View key={activity.id}>
              {index > 0 ? <Divider /> : null}
              <Pressable
                onPress={() => router.push(`/evento/${id}/atividade/${activity.id}`)}
                style={({ pressed }) => [styles.activityRow, pressed ? { opacity: 0.6 } : undefined]}
              >
                <View style={{ flexShrink: 1, gap: 2 }}>
                  <Text style={[styles.activityTitle, { color: palette.text }]}>{activity.title}</Text>
                  <Text style={[styles.caption, { color: palette.mutedText }]}>
                    pagou {nameOf(activity.paidByParticipantId)} · divide entre {activity.splitWithParticipantIds.length}
                  </Text>
                </View>
                <Text style={[styles.activityAmount, { color: palette.text }]}>{formatBRL(activity.amountCents)}</Text>
              </Pressable>
            </View>
          ))
        )}
      </Card>

      {!event.finalizedAt ? (
        confirmingFinalize ? (
          <View style={[styles.finalizeBox, { backgroundColor: palette.successSoft, borderColor: palette.success }]}>
            <Text style={[styles.finalizeText, { color: palette.text }]}>
              Finalizar "{event.name}"? O relatório de acerto será gerado e novos lançamentos ficam bloqueados.
            </Text>
            <View style={styles.rowButtons}>
              <Button label="Cancelar" variant="secondary" small onPress={() => setConfirmingFinalize(false)} />
              <Button label="Finalizar e ver relatório" small onPress={performFinalize} />
            </View>
          </View>
        ) : (
          <Button label="🏁 Finalizar evento" variant="secondary" onPress={() => setConfirmingFinalize(true)} />
        )
      ) : null}
    </ScrollScreen>
  );
}

const styles = StyleSheet.create({
  total: { fontSize: 34, fontWeight: '900' },
  caption: { fontSize: 13 },
  rowButtons: { flexDirection: 'row', gap: 8, marginTop: 4, flexWrap: 'wrap' },
  balanceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 10 },
  balanceName: { fontSize: 16, fontWeight: '700' },
  settlement: { fontSize: 15, paddingVertical: 2 },
  activityRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 10 },
  activityTitle: { fontSize: 16, fontWeight: '700' },
  activityAmount: { fontSize: 15, fontWeight: '800' },
  finalizedNote: { fontSize: 14, fontWeight: '700' },
  finalizeBox: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 10 },
  finalizeText: { fontSize: 14, fontWeight: '600' },
});
