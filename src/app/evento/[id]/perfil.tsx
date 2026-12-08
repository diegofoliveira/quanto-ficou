import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { PaymentProfileForm } from '@/components/payment-profile-form';
import { Button, Card, EmptyState, ErrorBanner, ScrollScreen } from '@/components/ui';
import { emptyPaymentProfile, validateProfile } from '@/lib/payments';
import { usePalette } from '@/lib/theme';
import { useQuantoFico } from '@/lib/store';

export default function ParticipantProfileScreen() {
  const { id, p } = useLocalSearchParams<{ id: string; p: string }>();

  const palette = usePalette();
  const participants = useQuantoFico((s) => s.participants);
  const updateParticipant = useQuantoFico((s) => s.updateParticipant);

  const participant = useMemo(
    () => participants.find((check) => check.id === p && check.eventId === id),
    [participants, p, id],
  );

  const [name, setName] = useState(participant?.name ?? '');
  const [profile, setProfile] = useState(participant?.payment ?? emptyPaymentProfile());
  const [error, setError] = useState<string | null>(null);

  if (!participant) {
    return (
      <ScrollScreen>
        <EmptyState icon="🤷" title="Participante não encontrado" message="Volte e tente de novo." />
        <Button variant="secondary" label="Voltar" onPress={() => router.back()} />
      </ScrollScreen>
    );
  }

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Informe o nome.');
      return;
    }
    const profileError = validateProfile(profile);
    if (profileError) {
      setError(profileError);
      return;
    }
    const profileConfigured = profile.acceptsPix || profile.acceptsBank || profile.acceptsCard;
    updateParticipant(participant.id, {
      name: trimmed,
      payment: profileConfigured ? profile : null,
    });
    router.back();
  };

  return (
    <ScrollScreen>
      <Stack.Screen options={{ title: 'Perfil de pagamento' }} />
      {error ? <ErrorBanner message={error} /> : null}
      <Card>
        <PaymentProfileForm name={name} onNameChange={setName} nameLabel="Nome" profile={profile} onProfileChange={setProfile} />
      </Card>
      <View style={styles.actions}>
        <Button label="Salvar perfil" onPress={save} />
      </View>
    </ScrollScreen>
  );
}

const styles = StyleSheet.create({
  actions: { marginTop: 4 },
});
