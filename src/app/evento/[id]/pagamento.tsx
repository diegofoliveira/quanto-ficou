import { useMemo } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { PaymentForm } from '@/components/payment-form';
import { Button, EmptyState, ScrollScreen } from '@/components/ui';
import { useQuantoFico } from '@/lib/store';
import { computeBalances, computeSettlements } from '@/lib/split';

export default function NewPaymentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const events = useQuantoFico((s) => s.events);
  const allParticipants = useQuantoFico((s) => s.participants);
  const allActivities = useQuantoFico((s) => s.activities);
  const allPayments = useQuantoFico((s) => s.payments);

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

  /** o que cada par ainda deve: sugestão de acerto menos o que já foi pago */
  const outstandingByPair = useMemo<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const settlement of settlements) {
      map[`${settlement.fromId}>${settlement.toId}`] = settlement.amountCents;
    }
    for (const payment of payments) {
      const pairKey = `${payment.fromParticipantId}>${payment.toParticipantId}`;
      map[pairKey] = (map[pairKey] ?? 0) - payment.amountCents;
    }
    return map;
  }, [settlements, payments]);

  const suggestedPair = useMemo(() => {
    for (const settlement of settlements) {
      const remaining = outstandingByPair[`${settlement.fromId}>${settlement.toId}`];
      if ((remaining ?? 0) > 0) {
        return {
          fromParticipantId: settlement.fromId,
          toParticipantId: settlement.toId,
          amountCents: remaining ?? 0,
        };
      }
    }
    return null;
  }, [settlements, outstandingByPair]);

  if (!event || participants.length < 2) {
    return (
      <ScrollScreen>
        <EmptyState
          icon="👥"
          title={event ? 'Participantes insuficientes' : 'Evento não encontrado'}
          message={event ? 'São necessárias ao menos duas pessoas para registrar um pagamento.' : 'Volte e tente de novo.'}
        />
        <Button variant="secondary" label="Voltar" onPress={() => router.back()} />
      </ScrollScreen>
    );
  }

  return (
    <ScrollScreen>
      <Stack.Screen options={{ title: 'Registrar pagamento' }} />
      <PaymentForm
        eventId={event.id}
        participants={participants}
        outstandingByPair={outstandingByPair}
        initialPair={suggestedPair}
        onDone={() => router.back()}
      />
    </ScrollScreen>
  );
}
