import { useEffect, useMemo, useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { Alert, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Card, Chip, ErrorBanner, SectionTitle } from '@/components/ui';
import { removeReceipts, saveReceipt } from '@/lib/files';
import { formatBRL, parseMoneyInputToCents, reaisInputFromCents } from '@/lib/format';
import { describeProfile } from '@/lib/payments';
import { usePalette } from '@/lib/theme';
import { useQuantoFico } from '@/lib/store';
import type { Participant } from '@/lib/types';

interface Props {
  eventId: string;
  participants: Participant[];
  /** saldo restante por par "fromId>toId"; usado para pré-preencher o valor */
  outstandingByPair: Record<string, number>;
  /** par de acerto sugerido, pré-selecionado */
  initialPair?: { fromParticipantId: string; toParticipantId: string; amountCents: number } | null;
  onDone: () => void;
}

/** Formulário para registrar um pagamento entre participantes (com comprovantes). */
export function PaymentForm({ participants, outstandingByPair, initialPair, onDone, eventId }: Props) {
  const palette = usePalette();

  const [fromId, setFromId] = useState(initialPair?.fromParticipantId ?? participants[0]?.id ?? '');
  const [toId, setToId] = useState(initialPair?.toParticipantId ?? '');
  const [amountText, setAmountText] = useState(
    initialPair && initialPair.amountCents > 0 ? reaisInputFromCents(initialPair.amountCents) : '',
  );
  const [uris, setUris] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [savingPhoto, setSavingPhoto] = useState(false);

  const createdThisSessionRef = useRef<string[]>([]);
  const submittedRef = useRef(false);

  const addPayment = useQuantoFico((s) => s.addPayment);

  const toReceiverInfo = useMemo(
    () => describeProfile(participants.find((participant) => participant.id === toId)?.payment),
    [participants, toId],
  );

  useEffect(() => {
    return () => {
      if (!submittedRef.current && createdThisSessionRef.current.length > 0) {
        void removeReceipts(createdThisSessionRef.current);
      }
    };
  }, []);

  const selectFrom = (participantId: string) => {
    setFromId(participantId);
    const remaining = outstandingByPair[`${participantId}>${toId}`];
    if (remaining !== undefined && remaining > 0) setAmountText(reaisInputFromCents(remaining));
  };

  const selectTo = (participantId: string) => {
    setToId(participantId);
    const remaining = outstandingByPair[`${fromId}>${participantId}`];
    if (remaining !== undefined && remaining > 0) setAmountText(reaisInputFromCents(remaining));
  };

  const saveAssets = async (assets: ImagePicker.ImagePickerAsset[]) => {
    if (assets.length === 0) return;
    setSavingPhoto(true);
    for (const asset of assets) {
      try {
        const savedUri = await saveReceipt(asset.uri);
        createdThisSessionRef.current.push(savedUri);
        const uriToAppend = savedUri;
        setUris((prev) => (prev.includes(uriToAppend) ? prev : [...prev, uriToAppend]));
      } catch {
        setError('Não foi possível guardar a foto.');
      }
    }
    setSavingPhoto(false);
  };

  const pickCamera = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setError('Permissão da câmera negada.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 });
    await saveAssets(result.canceled ? [] : (result.assets ?? []));
  };

  const pickGallery = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError('Permissão da galeria negada.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
      allowsMultipleSelection: true,
      selectionLimit: 5,
    });
    await saveAssets(result.canceled ? [] : (result.assets ?? []));
  };

  const askPhotoSource = () => {
    if (Platform.OS === 'web') {
      // no navegador vai direto para a galeria (a câmera web é limitada)
      void pickGallery();
      return;
    }
    Alert.alert('Comprovante do pagamento', 'De onde você quer pegar a foto?', [
      { text: 'Câmera 📷', onPress: () => void pickCamera() },
      { text: 'Galeria 🖼️', onPress: () => void pickGallery() },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  };

  const removePhoto = (uri: string) => {
    setUris((prev) => prev.filter((checkUri) => checkUri !== uri));
    if (createdThisSessionRef.current.includes(uri)) {
      createdThisSessionRef.current = createdThisSessionRef.current.filter((checkUri) => checkUri !== uri);
      void removeReceipts([uri]);
    }
  };

  const submit = () => {
    const amount = parseMoneyInputToCents(amountText) ?? 0;
    if (!fromId) {
      setError('Escolha quem pagou.');
      return;
    }
    if (!toId) {
      setError('Escolha quem recebeu.');
      return;
    }
    if (fromId === toId) {
      setError('Quem paga e quem recebe precisam ser pessoas diferentes.');
      return;
    }
    if (amount <= 0) {
      setError('Informe o valor do pagamento.');
      return;
    }

    submittedRef.current = true;
    addPayment({
      eventId,
      fromParticipantId: fromId,
      toParticipantId: toId,
      amountCents: amount,
      receiptUris: uris,
    });
    createdThisSessionRef.current = [];
    onDone();
  };

  const amountCentsInput = parseMoneyInputToCents(amountText) ?? 0;

  return (
    <Card>
      {error ? <ErrorBanner message={error} /> : null}

      <View style={{ gap: 8 }}>
        <SectionTitle>Quem pagou</SectionTitle>
        <View style={styles.chipRow}>
          {participants.map((participant) => (
            <Chip
              key={participant.id}
              label={participant.name}
              selected={fromId === participant.id}
              onPress={() => selectFrom(participant.id)}
            />
          ))}
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <SectionTitle>Para quem</SectionTitle>
        <View style={styles.chipRow}>
          {participants.map((participant) => (
            <Chip
              key={participant.id}
              label={participant.name}
              selected={toId === participant.id}
              onPress={() => selectTo(participant.id)}
            />
          ))}
        </View>
        {toReceiverInfo ? (
          <Text style={[styles.moneyHint, { color: palette.text }]}>💳 como recebe {toReceiverInfo}</Text>
        ) : toId ? (
          <Text style={[styles.moneyHint, { color: palette.mutedText }]}>Sem meios de pagamento configurados para essa pessoa.</Text>
        ) : null}
      </View>

      <View style={styles.moneyWrap}>
        <Text style={[styles.fieldLabel, { color: palette.mutedText }]}>Valor pago</Text>
        <View style={[styles.moneyField, { backgroundColor: palette.card, borderColor: palette.border }]}>
          <Text style={[styles.moneyPrefix, { color: palette.mutedText }]}>R$</Text>
          <TextInput
            value={amountText}
            onChangeText={setAmountText}
            placeholder="0,00"
            placeholderTextColor={palette.mutedText}
            keyboardType="decimal-pad"
            style={[styles.moneyInput, { color: palette.text }]}
          />
        </View>
        {amountCentsInput > 0 ? (
          <Text style={[styles.moneyHint, { color: palette.primary, fontWeight: '700' }]}>
            valor: {formatBRL(amountCentsInput)}
          </Text>
        ) : (
          <Text style={[styles.moneyHint, { color: palette.mutedText }]}>
            ao trocar as pessoas, o valor sugerido (o que falta) vem preenchido
          </Text>
        )}
      </View>

      <View style={{ gap: 8 }}>
        <SectionTitle>Comprovantes</SectionTitle>
        <View style={styles.photoRow}>
          <Button label="📷 Câmera" variant="secondary" small onPress={askPhotoSource} />
          <Text style={{ color: palette.mutedText, fontSize: 12 }}>pix, recibo ou print do pagamento</Text>
        </View>
        {savingPhoto ? <Text style={[styles.moneyHint, { color: palette.mutedText }]}>salvando foto…</Text> : null}
        {uris.length > 0 ? (
          <View style={styles.thumbRow}>
            {uris.map((uri) => (
              <View key={uri} style={styles.thumbWrap}>
                <Image source={{ uri }} style={styles.thumb} contentFit="cover" />
                <Pressable onPress={() => removePhoto(uri)} hitSlop={10} style={[styles.thumbRemove, { backgroundColor: palette.danger }]}>
                  <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>✕</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      <View style={styles.actions}>
        <Button label="Cancelar" variant="ghost" onPress={onDone} />
        <Button label="Salvar pagamento" onPress={submit} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  moneyWrap: { gap: 6 },
  fieldLabel: { fontSize: 13, fontWeight: '600' },
  moneyField: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  moneyPrefix: { fontSize: 15, fontWeight: '700' },
  moneyInput: { flex: 1, fontSize: 17, padding: 0 },
  moneyHint: { fontSize: 12 },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  thumbRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  thumbWrap: { width: 84, height: 84 },
  thumb: { width: 84, height: 84, borderRadius: 12 },
  thumbRemove: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8, marginTop: 4 },
});
