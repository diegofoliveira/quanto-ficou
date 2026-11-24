import { useMemo } from 'react';
import { Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { Badge, Button, Card, Divider, EmptyState, ScrollScreen, SectionTitle } from '@/components/ui';
import { formatBRL, formatPeriod } from '@/lib/format';
import { usePalette } from '@/lib/theme';
import { useQuantoFico } from '@/lib/store';
import { computeBalances, computeSettlements } from '@/lib/split';

export default function EventReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const palette = usePalette();
  const events = useQuantoFico((s) => s.events);
  const allParticipants = useQuantoFico((s) => s.participants);
  const allActivities = useQuantoFico((s) => s.activities);
  const reopenEvent = useQuantoFico((s) => s.reopenEvent);

  const event = useMemo(() => events.find((checkEvent) => checkEvent.id === id), [events, id]);
  const participants = useMemo(
    () => allParticipants.filter((participant) => participant.eventId === id),
    [allParticipants, id],
  );
  const activities = useMemo(
    () => allActivities.filter((checkActivity) => checkActivity.eventId === id),
    [allActivities, id],
  );
  const balances = useMemo(() => computeBalances(participants, activities), [participants, activities]);
  const settlements = useMemo(() => computeSettlements(balances), [balances]);
  const nameById = useMemo(() => new Map(participants.map((p) => [p.id, p.name])), [participants]);
  const total = useMemo(() => activities.reduce((sum, a) => sum + a.amountCents, 0), [activities]);

  const nameOf = (participantId: string): string => nameById.get(participantId) ?? '?';

  if (!event) {
    return (
      <ScrollScreen>
        <EmptyState icon="🤷" title="Evento não encontrado" message="Ele pode ter sido excluído." />
        <Button variant="secondary" label="Voltar" onPress={() => router.back()} />
      </ScrollScreen>
    );
  }

  const period = formatPeriod(event.startDate, event.endDate);
  const finalizedAt = event.finalizedAt
    ? new Date(event.finalizedAt).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const buildReportText = (): string => {
    const lines: string[] = [];
    lines.push(`🧾 Relatório — ${event.name}`);
    if (period) lines.push(period);
    lines.push(
      `Total: ${formatBRL(total)} · ${activities.length} ${activities.length === 1 ? 'atividade' : 'atividades'} · ${participants.length} pessoas`,
    );
    if (finalizedAt) lines.push(`Finalizado em ${finalizedAt}`);

    lines.push('', 'Quem paga para quem:');
    if (settlements.length === 0) {
      lines.push('Tudo em dia, ninguém deve nada 🎉');
    } else {
      for (const settlement of settlements) {
        lines.push(`• ${nameOf(settlement.fromId)} paga ${formatBRL(settlement.amountCents)} para ${nameOf(settlement.toId)}`);
      }
    }

    lines.push('', 'Saldo por pessoa:');
    for (const balance of balances) {
      const estado =
        balance.netCents > 0
          ? `a receber ${formatBRL(balance.netCents)}`
          : balance.netCents < 0
            ? `deve ${formatBRL(-balance.netCents)}`
            : 'em dia';
      lines.push(`• ${balance.name}: pagou ${formatBRL(balance.paidCents)}, consome ${formatBRL(balance.shareCents)}, ${estado}`);
    }

    if (activities.length > 0) {
      lines.push('', 'Atividades:');
      for (const activity of activities) {
        lines.push(
          `• ${activity.title} (${formatBRL(activity.amountCents)}) — pagou ${nameOf(activity.paidByParticipantId)}, dividida entre ${activity.splitWithParticipantIds.length}`,
        );
      }
    }

    lines.push('', '— gerado pelo app Quanto Fico');
    return lines.join('\n');
  };

  const shareReport = () => {
    void Share.share({ message: buildReportText() });
  };

  return (
    <ScrollScreen>
      <Stack.Screen options={{ title: 'Relatório' }} />

      <Card>
        <SectionTitle>Resumo</SectionTitle>
        <Text style={[styles.total, { color: palette.text }]}>{formatBRL(total)}</Text>
        <Text style={[styles.caption, { color: palette.mutedText }]}>
          {activities.length} {activities.length === 1 ? 'atividade' : 'atividades'} ·{' '}
          {participants.length} {participants.length === 1 ? 'participante' : 'participantes'}
        </Text>
        {period ? <Text style={[styles.caption, { color: palette.mutedText }]}>{period}</Text> : null}
        {finalizedAt ? <Text style={[styles.finalized, { color: palette.success }]}>✅ Finalizado em {finalizedAt}</Text> : null}
      </Card>

      <Card>
        <SectionTitle>Quem paga para quem</SectionTitle>
        {settlements.length === 0 ? (
          <Text style={[styles.caption, { color: palette.mutedText }]}>Tudo em dia, ninguém deve nada 🎉</Text>
        ) : (
          settlements.map((settlement, index) => (
            <View key={`${settlement.fromId}-${settlement.toId}-${index}`}>
              {index > 0 ? <Divider /> : null}
              <Text style={[styles.settleLine, { color: palette.text }]}>
                <Text style={{ color: palette.mutedText }}>{nameOf(settlement.fromId)} paga </Text>
                <Text style={{ color: palette.danger, fontWeight: '800' }}>{formatBRL(settlement.amountCents)}</Text>
                <Text style={{ color: palette.mutedText }}> para {nameOf(settlement.toId)}</Text>
              </Text>
            </View>
          ))
        )}
      </Card>

      <Card>
        <SectionTitle>Saldo por pessoa</SectionTitle>
        {balances.map((balance, index) => (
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
        ))}
      </Card>

      <Card>
        <SectionTitle>{`Atividades (${activities.length})`}</SectionTitle>
        {activities.length === 0 ? (
          <Text style={[styles.caption, { color: palette.mutedText }]}>Nenhuma atividade lançada.</Text>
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

      {Platform.OS !== 'web' ? <Button label="📤 Compartilhar relatório" onPress={shareReport} /> : null}
      {event.finalizedAt ? (
        <Button label="↩️ Reabrir evento (voltar a editar)" variant="ghost" small onPress={() => reopenEvent(event.id)} />
      ) : null}
    </ScrollScreen>
  );
}

const styles = StyleSheet.create({
  total: { fontSize: 34, fontWeight: '900' },
  caption: { fontSize: 13 },
  finalized: { fontSize: 14, fontWeight: '700' },
  settleLine: { fontSize: 16, paddingVertical: 10 },
  balanceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 10 },
  balanceName: { fontSize: 16, fontWeight: '700' },
  activityRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 10 },
  activityTitle: { fontSize: 16, fontWeight: '700' },
  activityAmount: { fontSize: 15, fontWeight: '800' },
});
