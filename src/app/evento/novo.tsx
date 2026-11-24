import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';

import { Button, Card, Chip, ErrorBanner, Input, ScrollScreen, SectionTitle } from '@/components/ui';
import { parseDateBRToISO } from '@/lib/format';
import { useQuantoFico } from '@/lib/store';
import { EVENT_KINDS, type EventKind } from '@/lib/types';

export default function NewEventScreen() {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<EventKind>('viagem');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [error, setError] = useState<string | null>(null);

  const addEvent = useQuantoFico((s) => s.addEvent);

  const create = () => {
    if (!name.trim()) {
      setError('Dê um nome para o evento.');
      return;
    }
    const startISO = startDate.trim() ? parseDateBRToISO(startDate) : null;
    if (startDate.trim() && !startISO) {
      setError('Data inicial inválida. Use o formato DD/MM/AAAA.');
      return;
    }
    const endISO = endDate.trim() ? parseDateBRToISO(endDate) : null;
    if (endDate.trim() && !endISO) {
      setError('Data final inválida. Use o formato DD/MM/AAAA.');
      return;
    }
    if (startISO && endISO && endISO < startISO) {
      setError('A data final precisa ser depois da inicial.');
      return;
    }
    const event = addEvent({ name, kind, startDate: startISO, endDate: endISO });
    router.replace(`/evento/${event.id}`);
  };

  return (
    <ScrollScreen>
      <Card>
        {error ? <ErrorBanner message={error} /> : null}
        <Input label="Nome do evento" value={name} onChangeText={setName} placeholder="ex.: Viagem pra praia 🏖️" />
        <View style={styles.section}>
          <SectionTitle>Tipo do evento</SectionTitle>
          <View style={styles.chipRow}>
            {EVENT_KINDS.map((option) => (
              <Chip
                key={option.value}
                label={`${option.icon} ${option.label}`}
                selected={kind === option.value}
                onPress={() => setKind(option.value)}
              />
            ))}
          </View>
        </View>
        <Input label="Começa em" value={startDate} onChangeText={setStartDate} placeholder="DD/MM/AAAA" hint="opcional" />
        <Input label="Termina em" value={endDate} onChangeText={setEndDate} placeholder="DD/MM/AAAA" hint="opcional" />
        <View style={styles.actions}>
          <Button label="Cancelar" variant="ghost" onPress={() => router.back()} />
          <Button label="Criar evento" onPress={create} />
        </View>
      </Card>
    </ScrollScreen>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
});
