import { useMemo } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { ActivityForm } from '@/components/activity-form';
import { Button, EmptyState, ScrollScreen } from '@/components/ui';
import { useQuantoFico } from '@/lib/store';

export default function NewActivityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const events = useQuantoFico((s) => s.events);
  const allParticipants = useQuantoFico((s) => s.participants);

  const event = useMemo(() => events.find((checkEvent) => checkEvent.id === id), [events, id]);
  const participants = useMemo(
    () => allParticipants.filter((participant) => participant.eventId === id),
    [allParticipants, id],
  );

  if (!event || participants.length === 0) {
    return (
      <ScrollScreen>
        <EmptyState
          icon="👥"
          title={event ? 'Nenhum participante' : 'Evento não encontrado'}
          message={event ? 'Adicione participantes antes de lançar atividades.' : 'Volte e tente de novo.'}
        />
        {event ? (
          <Button variant="secondary" label="Adicionar participantes" onPress={() => router.push(`/evento/${id}/participantes`)} />
        ) : (
          <Button variant="secondary" label="Voltar" onPress={() => router.back()} />
        )}
      </ScrollScreen>
    );
  }

  return (
    <ScrollScreen>
      <Stack.Screen options={{ title: 'Nova atividade' }} />
      <ActivityForm eventId={event.id} participants={participants} onDone={() => router.back()} />
    </ScrollScreen>
  );
}
