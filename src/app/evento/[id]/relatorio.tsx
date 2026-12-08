import { useMemo, useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { Badge, Button, Card, Divider, EmptyState, ScrollScreen, SectionTitle } from '@/components/ui';
import { formatBRL, formatPeriod } from '@/lib/format';
import { describeProfile } from '@/lib/payments';
import { usePalette } from '@/lib/theme';
import { useQuantoFico } from '@/lib/store';
import { computeBalances, computeSettlements } from '@/lib/split';

export default function EventReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const palette = usePalette();
  const events = useQuantoFico((s) => s.events);
  const allParticipants = useQuantoFico((s) => s.participants);
  const allActivities = useQuantoFico((s) => s.activities);
  const allPayments = useQuantoFico((s) => s.payments);
  const reopenEvent = useQuantoFico((s) => s.reopenEvent);
  const deletePayment = useQuantoFico((s) => s.deletePayment);

  // confirmação inline para excluir um pagamento do histórico
  const [pendingDeletePaymentId, setPendingDeletePaymentId] = useState<string | null>(null);

  const event = useMemo(() => events.find((checkEvent) => checkEvent.id === id), [events, id]);
  const participants = useMemo(
    () => allParticipants.filter((participant) => participant.eventId === id),
    [allParticipants, id],
  );
  const activities = useMemo(
    () => allActivities.filter((checkActivity) => checkActivity.eventId === id),
    [allActivities, id],
  );
  const payments = useMemo(
    () => allPayments.filter((checkPayment) => checkPayment.eventId === id),
    [allPayments, id],
  );

  const balances = useMemo(() => computeBalances(participants, activities), [participants, activities]);
  const settlements = useMemo(() => computeSettlements(balances), [balances]);
  const nameById = useMemo(() => new Map(participants.map((p) => [p.id, p.name])), [participants]);
  /** "como recebe" de cada pessoa: Pix/banco/cartão, para quem precisa pagar */
  const paymentInfoById = useMemo(
    () =>
      new Map(participants.map((participant) => [participant.id, describeProfile(participant.payment)])),
    [participants],
  );
  const total = useMemo(() => activities.reduce((sum, a) => sum + a.amountCents, 0), [activities]);

  /** total pago por par "fromId>toId" registrando os pagamentos */
  const paidByPair = useMemo(() => {
    const map = new Map<string, number>();
    for (const payment of payments) {
      const pairKey = `${payment.fromParticipantId}>${payment.toParticipantId}`;
      map.set(pairKey, (map.get(pairKey) ?? 0) + payment.amountCents);
    }
    return map;
  }, [payments]);

  /** quanto ainda falta pagar (sugestão de acerto menos o que já foi pago) */
  const totalOutstanding = useMemo(
    () =>
      settlements.reduce(
        (sum, settlement) =>
          sum + Math.max(0, settlement.amountCents - (paidByPair.get(`${settlement.fromId}>${settlement.toId}`) ?? 0)),
        0,
      ),
    [settlements, paidByPair],
  );
  const allSettled = settlements.length > 0 && totalOutstanding === 0;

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
        const pairKey = `${settlement.fromId}>${settlement.toId}`;
        const remaining = Math.max(0, settlement.amountCents - (paidByPair.get(pairKey) ?? 0));
        if (remaining > 0) {
          lines.push(`• ${nameOf(settlement.fromId)} paga ${formatBRL(remaining)} para ${nameOf(settlement.toId)} (falta)`);
        } else {
          lines.push(`• ${nameOf(settlement.fromId)} → ${nameOf(settlement.toId)}: quitado ✅`);
        }
      }
    }

    if (payments.length > 0) {
      lines.push('', 'Pagamentos registrados:');
      for (const payment of payments) {
        const paymentDate = new Date(payment.date).toLocaleString('pt-BR', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
        lines.push(
          `• ${nameOf(payment.fromParticipantId)} pagou ${formatBRL(payment.amountCents)} para ${nameOf(payment.toParticipantId)} em ${paymentDate}${payment.receiptUris.length > 0 ? ` (${payment.receiptUris.length} comprovante${payment.receiptUris.length > 1 ? 's' : ''})` : ''}`,
        );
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
        {event.finalizedAt && settlements.length > 0 ? (
          <Text style={[styles.finalized, { color: allSettled ? palette.success : palette.danger }]}>
            {allSettled
              ? '🏆 Tudo acertado! O histórico de pagamentos fica registrado abaixo.'
              : `💸 Faltam ${formatBRL(totalOutstanding)} para acertar tudo`}
          </Text>
        ) : null}
      </Card>

      <Card>
        <SectionTitle>Quem paga para quem</SectionTitle>
        {settlements.length === 0 ? (
          <Text style={[styles.caption, { color: palette.mutedText }]}>Tudo em dia, ninguém deve nada 🎉</Text>
        ) : (
          settlements.map((settlement, index) => {
            const pairKey = `${settlement.fromId}>${settlement.toId}`;
            const remaining = Math.max(0, settlement.amountCents - (paidByPair.get(pairKey) ?? 0));
            return (
              <View key={`${settlement.fromId}-${settlement.toId}-${index}`}>
                {index > 0 ? <Divider /> : null}
                {remaining > 0 ? (
                  <View style={styles.settleRow}>
                    <View style={{ flexShrink: 1, gap: 2 }}>
                      <Text style={[styles.settleLine, { color: palette.text }]}>
                        {nameOf(settlement.fromId)} paga {formatBRL(remaining)} para {nameOf(settlement.toId)}
                      </Text>
                      <Text style={[styles.caption, { color: palette.mutedText }]}>
                        {(paidByPair.get(pairKey) ?? 0) > 0
                          ? `já pago ${formatBRL(paidByPair.get(pairKey) ?? 0)} de ${formatBRL(settlement.amountCents)}`
                          : `de um total de ${formatBRL(settlement.amountCents)}`}
                      </Text>
                      {paymentInfoById.get(settlement.toId) ? (
                        <Text style={[styles.caption, { color: palette.text }]}>
                          💳 como {nameOf(settlement.toId)} recebe: {paymentInfoById.get(settlement.toId)}
                        </Text>
                      ) : null}
                    </View>
                    {event.finalizedAt ? <Badge tone="negative">falta</Badge> : null}
                  </View>
                ) : (
                  <Text style={[styles.settleLine, { color: palette.success }]}>
                    ✅ {nameOf(settlement.fromId)} → {nameOf(settlement.toId)}: quitado
                  </Text>
                )}
              </View>
            );
          })
        )}
        {event.finalizedAt ? (
          <View style={styles.sectionAction}>
            <Button label="💸 Registrar pagamento" small onPress={() => router.push(`/evento/${id}/pagamento`)} />
          </View>
        ) : null}
      </Card>

      {payments.length > 0 ? (
        <Card>
          <SectionTitle>{`Histórico de pagamentos (${payments.length})`}</SectionTitle>
          {payments.map((payment, index) => {
            const paymentDate = new Date(payment.date).toLocaleString('pt-BR', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            });
            return (
              <View key={payment.id}>
                {index > 0 ? <Divider /> : null}
                <View style={styles.paymentRow}>
                  <View style={{ flexShrink: 1, gap: 4 }}>
                    <Text style={[styles.settleLine, { color: palette.text }]}>
                      {nameOf(payment.fromParticipantId)}{' '}
                      <Text style={{ color: palette.success, fontWeight: '800' }}>{formatBRL(payment.amountCents)}</Text>{' '}
                      para {nameOf(payment.toParticipantId)}
                    </Text>
                    <Text style={[styles.caption, { color: palette.mutedText }]}>
                      {paymentDate} ·{' '}
                      {payment.receiptUris.length > 0
                        ? `${payment.receiptUris.length} comprovante${payment.receiptUris.length > 1 ? 's' : ''}`
                        : 'sem comprovante'}
                    </Text>
                    {payment.receiptUris.length > 0 ? (
                      <View style={styles.thumbRow}>
                        {payment.receiptUris.map((uri) => (
                          <Image key={uri} source={{ uri }} style={styles.thumb} contentFit="cover" />
                        ))}
                      </View>
                    ) : null}
                  </View>
                  {pendingDeletePaymentId === payment.id ? (
                    <View style={styles.confirmRow}>
                      <Pressable
                        onPress={() => {
                          setPendingDeletePaymentId(null);
                          deletePayment(payment.id);
                        }}
                        style={[styles.pill, { backgroundColor: palette.danger }]}
                      >
                        <Text style={[styles.pillLabel, { color: '#FFFFFF' }]}>Excluir</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setPendingDeletePaymentId(null)}
                        style={[styles.pill, { backgroundColor: palette.chip }]}
                      >
                        <Text style={[styles.pillLabel, { color: palette.primary }]}>Cancelar</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <Pressable
                      onPress={() => setPendingDeletePaymentId(payment.id)}
                      hitSlop={10}
                      style={({ pressed }) => [styles.paymentRemove, { opacity: pressed ? 0.4 : 1 }]}
                    >
                      <Text style={{ color: palette.danger, fontWeight: '800', fontSize: 16 }}>✕</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })}
        </Card>
      ) : null}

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

      <Button label="🧾 Extrato por pessoa" variant="secondary" onPress={() => router.push(`/evento/${id}/extrato`)} />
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
  settleLine: { fontSize: 15, paddingVertical: 6 },
  settleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 4 },
  sectionAction: { paddingTop: 10 },
  paymentRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, paddingVertical: 10 },
  paymentRemove: { padding: 6 },
  confirmRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pill: { borderRadius: 999, paddingVertical: 5, paddingHorizontal: 12 },
  pillLabel: { fontSize: 12, fontWeight: '700' },
  thumbRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  thumb: { width: 56, height: 56, borderRadius: 8 },
  balanceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 10 },
  balanceName: { fontSize: 16, fontWeight: '700' },
  activityRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 10 },
  activityTitle: { fontSize: 16, fontWeight: '700' },
  activityAmount: { fontSize: 15, fontWeight: '800' },
});
