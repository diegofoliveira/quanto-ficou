import { useMemo, useState } from 'react';
import { Platform, Share, StyleSheet, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { Badge, Button, Card, Chip, Divider, EmptyState, ScrollScreen, SectionTitle } from '@/components/ui';
import { formatBRL, formatPeriod } from '@/lib/format';
import { usePalette } from '@/lib/theme';
import { useQuantoFico } from '@/lib/store';
import { computeStatement } from '@/lib/split';

export default function PersonStatementScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const palette = usePalette();
  const events = useQuantoFico((s) => s.events);
  const allParticipants = useQuantoFico((s) => s.participants);
  const allActivities = useQuantoFico((s) => s.activities);
  const allPayments = useQuantoFico((s) => s.payments);

  const [selectedId, setSelectedId] = useState<string | null>(null);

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

  const nameById = useMemo(() => new Map(participants.map((p) => [p.id, p.name])), [participants]);
  const personId = selectedId ?? participants[0]?.id ?? null;
  const statement = useMemo(
    () => (personId ? computeStatement(personId, activities) : null),
    [personId, activities],
  );
  const acertos = useMemo(
    () =>
      personId
        ? payments.filter((payment) => payment.fromParticipantId === personId || payment.toParticipantId === personId)
        : [],
    [personId, payments],
  );

  const nameOf = (participantId: string): string => nameById.get(participantId) ?? '?';
  const personName = personId ? nameById.get(personId) ?? '?' : null;
  const period = event ? formatPeriod(event.startDate, event.endDate) : null;

  if (!event || !personId || !statement) {
    return (
      <ScrollScreen>
        <EmptyState icon="🤷" title="Nada por aqui" message="Crie o evento e adicione participantes para ver o extrato." />
        <Button variant="secondary" label="Voltar" onPress={() => router.back()} />
      </ScrollScreen>
    );
  }

  const fmtDateTime = (iso: string): string =>
    new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

  const buildStatementText = (): string => {
    const lines: string[] = [];
    lines.push(`🧾 Extrato — ${personName}`);
    lines.push(`Evento: ${event.name}${period ? ` · ${period}` : ''}`);
    lines.push('');
    if (statement.lines.length === 0) {
      lines.push('Sem movimentações.');
    } else {
      lines.push('Movimentações:');
      for (const line of statement.lines) {
        const movement = line.inCents > 0
          ? `Pagou: ${line.title} (+${formatBRL(line.inCents)})`
          : `Sua parte: ${line.title} (-${formatBRL(line.outCents)})`;
        lines.push(`• ${fmtDateTime(line.date)} — ${movement} | saldo ${formatBRL(line.balanceCents)}`);
      }
      lines.push('');
      lines.push(`Entradas: ${formatBRL(statement.totalInCents)} · Consumo: ${formatBRL(statement.totalOutCents)}`);
    }
    const resumo =
      statement.finalCents > 0
        ? `Saldo final: a receber ${formatBRL(statement.finalCents)}`
        : statement.finalCents < 0
          ? `Saldo final: deve ${formatBRL(-statement.finalCents)}`
          : 'Saldo final: em dia';
    lines.push(resumo);

    if (acertos.length > 0) {
      lines.push('', 'Acertos (pagamentos):');
      for (const payment of acertos) {
        if (payment.fromParticipantId === personId) {
          lines.push(`• Pagou ${formatBRL(payment.amountCents)} para ${nameOf(payment.toParticipantId)} — ${fmtDateTime(payment.date)}`);
        } else {
          lines.push(`• Recebeu ${formatBRL(payment.amountCents)} de ${nameOf(payment.fromParticipantId)} — ${fmtDateTime(payment.date)}`);
        }
      }
    }
    lines.push('', '— gerado pelo app Quanto Fico');
    return lines.join('\n');
  };

  return (
    <ScrollScreen>
      <Stack.Screen options={{ title: 'Extrato' }} />

      <Card>
        <SectionTitle>Pessoa</SectionTitle>
        <View style={styles.chipRow}>
          {participants.map((participant) => (
            <Chip
              key={participant.id}
              label={participant.name}
              selected={personId === participant.id}
              onPress={() => setSelectedId(participant.id)}
            />
          ))}
        </View>
      </Card>

      <Card>
        <View style={styles.headerRow}>
          <View style={{ flexShrink: 1 }}>
            <Text style={[styles.personName, { color: palette.text }]}>{personName}</Text>
            <Text style={[styles.caption, { color: palette.mutedText }]}>
              entradas {formatBRL(statement.totalInCents)} · consumo {formatBRL(statement.totalOutCents)}
              {period ? ` · ${period}` : ''}
            </Text>
          </View>
          {statement.finalCents > 0 ? (
            <Badge tone="positive">{`a receber ${formatBRL(statement.finalCents)}`}</Badge>
          ) : statement.finalCents < 0 ? (
            <Badge tone="negative">{`deve ${formatBRL(-statement.finalCents)}`}</Badge>
          ) : (
            <Badge tone="neutral">em dia</Badge>
          )}
        </View>

        {statement.lines.length === 0 ? (
          <Text style={[styles.caption, { color: palette.mutedText }]}>Nenhuma movimentação para esta pessoa ainda.</Text>
        ) : (
          statement.lines.map((line, index) => (
            <View key={`${line.activityId}-${index}`}>
              {index > 0 ? <Divider /> : null}
              <View style={styles.lineRow}>
                <View style={{ flexShrink: 1, gap: 2 }}>
                  <Text style={[styles.lineLabel, { color: palette.text }]}>
                    {line.inCents > 0 ? 'Pagou' : 'Sua parte'}: {line.title}
                  </Text>
                  <Text style={[styles.caption, { color: palette.mutedText }]}>{fmtDateTime(line.date)}</Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 2 }}>
                  {line.inCents > 0 ? (
                    <Text style={{ color: palette.success, fontWeight: '800', fontSize: 15 }}>
                      {`+${formatBRL(line.inCents)}`}
                    </Text>
                  ) : (
                    <Text style={{ color: palette.danger, fontWeight: '800', fontSize: 15 }}>
                      {`-${formatBRL(line.outCents)}`}
                    </Text>
                  )}
                  <Text style={[styles.caption, { color: palette.mutedText }]}>
                    saldo {formatBRL(line.balanceCents)}
                  </Text>
                </View>
              </View>
            </View>
          ))
        )}
      </Card>

      {event.finalizedAt || acertos.length > 0 ? (
        <Card>
          <SectionTitle>Acertos (pagamentos)</SectionTitle>
          {acertos.length === 0 ? (
            <Text style={[styles.caption, { color: palette.mutedText }]}>Nenhum pagamento registrado.</Text>
          ) : (
            acertos.map((payment, index) => (
              <View key={payment.id}>
                {index > 0 ? <Divider /> : null}
                <Text style={[styles.settleLine, { color: palette.text }]}>
                  {payment.fromParticipantId === personId ? (
                    <>
                      Pagou <Text style={{ color: palette.danger, fontWeight: '800' }}>{formatBRL(payment.amountCents)}</Text> para{' '}
                      {nameOf(payment.toParticipantId)}{' '}
                    </>
                  ) : (
                    <>
                      Recebeu <Text style={{ color: palette.success, fontWeight: '800' }}>{formatBRL(payment.amountCents)}</Text> de{' '}
                      {nameOf(payment.fromParticipantId)}{' '}
                    </>
                  )}
                  <Text style={{ color: palette.mutedText, fontSize: 12 }}>
                    em {fmtDateTime(payment.date)}
                    {payment.receiptUris.length > 0 ? ` · ${payment.receiptUris.length} comprovante(s)` : ''}
                  </Text>
                </Text>
              </View>
            ))
          )}
        </Card>
      ) : null}

      {Platform.OS !== 'web' ? <Button label="📤 Compartilhar extrato" onPress={() => void Share.share({ message: buildStatementText() })} /> : null}
    </ScrollScreen>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  personName: { fontSize: 18, fontWeight: '800' },
  caption: { fontSize: 13 },
  lineRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 10 },
  lineLabel: { fontSize: 15, fontWeight: '600' },
  settleLine: { fontSize: 15, paddingVertical: 8, flexWrap: 'wrap' },
});
