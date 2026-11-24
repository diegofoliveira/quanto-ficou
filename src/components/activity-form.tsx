import { useEffect, useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { PickerActions, ParticipantPicker } from '@/components/participant-picker';
import { Button, Card, Chip, ErrorBanner, Input, SectionTitle } from '@/components/ui';
import { removeReceipts, saveReceipt } from '@/lib/files';
import { formatBRL, parseMoneyInputToCents } from '@/lib/format';
import { usePalette } from '@/lib/theme';
import { useQuantoFico } from '@/lib/store';
import { allocateShares } from '@/lib/split';
import type { Activity, Participant } from '@/lib/types';

interface Props {
  eventId: string;
  participants: Participant[];
  /** quando informado, o formulário edita essa atividade */
  activity?: Activity;
  onDone: () => void;
}

/** Valor em centavos -> texto pronto para o campo (100000 -> "1000" · 100050 -> "1.000,50"). */
function amountTextFromCents(cents: number): string {
  const reais = cents / 100;
  return Number.isInteger(reais) ? String(reais) : reais.toLocaleString('pt-BR', { minimumFractionDigits: 2 });
}

/** Formulário usado para criar e editar atividades (gasto + divisão + comprovantes). */
export function ActivityForm({ eventId, participants, activity, onDone }: Props) {
  const palette = usePalette();

  const [title, setTitle] = useState(activity?.title ?? '');
  // valor digitado em reais: "1000" = R$ 1.000,00 · aceita decimais com vírgula ou ponto
  const [amountText, setAmountText] = useState(activity ? amountTextFromCents(activity.amountCents) : '');
  const [paidById, setPaidById] = useState(activity?.paidByParticipantId ?? participants[0]?.id ?? '');
  const [splitIds, setSplitIds] = useState<string[]>(activity?.splitWithParticipantIds ?? participants.map((p) => p.id));
  const [uris, setUris] = useState<string[]>(activity?.receiptUris ?? []);
  const [error, setError] = useState<string | null>(null);
  const [savingPhoto, setSavingPhoto] = useState(false);

  /** fotos salvas no aparelho durante ESTA sessão de formulário */
  const createdThisSessionRef = useRef<string[]>([]);
  /** modo edição: arquivos existentes marcados para remoção (efetiva no salvar) */
  const removedSavedRef = useRef<string[]>([]);
  const submittedRef = useRef(false);

  const addActivity = useQuantoFico((s) => s.addActivity);
  const updateActivity = useQuantoFico((s) => s.updateActivity);

  useEffect(() => {
    return () => {
      // usuário saiu sem salvar: não deixa arquivos órfãos
      if (!submittedRef.current && createdThisSessionRef.current.length > 0) {
        void removeReceipts(createdThisSessionRef.current);
      }
    };
  }, []);

  const toggleSplit = (participantId: string) => {
    setSplitIds((prev) =>
      prev.includes(participantId) ? prev.filter((checkId) => checkId !== participantId) : [...prev, participantId],
    );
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
    Alert.alert('Comprovante', 'De onde você quer pegar a foto?', [
      { text: 'Câmera 📷', onPress: () => void pickCamera() },
      { text: 'Galeria 🖼️', onPress: () => void pickGallery() },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  };

  const removePhoto = (uri: string) => {
    setUris((prev) => prev.filter((checkUri) => checkUri !== uri));
    if (activity) {
      // na edição, só apagamos o arquivo de verdade quando salvar
      if (!removedSavedRef.current.includes(uri)) removedSavedRef.current.push(uri);
      createdThisSessionRef.current = createdThisSessionRef.current.filter((checkUri) => checkUri !== uri);
      return;
    }
    if (createdThisSessionRef.current.includes(uri)) {
      createdThisSessionRef.current = createdThisSessionRef.current.filter((checkUri) => checkUri !== uri);
      void removeReceipts([uri]);
    }
  };

  const submit = () => {
    const trimmed = title.trim();
    const amount = parseMoneyInputToCents(amountText) ?? 0;
    if (!trimmed) {
      setError('Dê um nome para a atividade.');
      return;
    }
    if (amount <= 0) {
      setError('Informe o valor gastado.');
      return;
    }
    if (!paidById) {
      setError('Selecione quem pagou.');
      return;
    }
    if (splitIds.length === 0) {
      setError('Marque quem divide a conta (ao menos uma pessoa).');
      return;
    }

    submittedRef.current = true;
    if (activity) {
      if (removedSavedRef.current.length > 0) void removeReceipts(removedSavedRef.current);
      updateActivity(activity.id, {
        title: trimmed,
        amountCents: amount,
        paidByParticipantId: paidById,
        splitWithParticipantIds: splitIds,
        receiptUris: uris,
      });
    } else {
      addActivity({
        eventId,
        title: trimmed,
        amountCents: amount,
        paidByParticipantId: paidById,
        splitWithParticipantIds: splitIds,
        receiptUris: uris,
      });
    }
    createdThisSessionRef.current = [];
    onDone();
  };

  const amountCentsInput = parseMoneyInputToCents(amountText) ?? 0;
  const previewShares = amountCentsInput > 0 && splitIds.length > 0 ? allocateShares(amountCentsInput, splitIds.length) : null;

  return (
    <Card>
      {error ? <ErrorBanner message={error} /> : null}

      <Input label="O que foi?" value={title} onChangeText={setTitle} placeholder="ex.: Jantar no restaurante" />

      <View style={styles.moneyWrap}>
        <Text style={[styles.fieldLabel, { color: palette.mutedText }]}>Quanto custou</Text>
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
            valor: R$ {formatBRL(amountCentsInput)}
          </Text>
        ) : (
          <Text style={[styles.moneyHint, { color: palette.mutedText }]}>
            em reais: 1000 = R$ 1.000,00 · 1000,50 = R$ 1.000,50
          </Text>
        )}
      </View>

      <View style={{ gap: 8 }}>
        <SectionTitle>Quem pagou</SectionTitle>
        <View style={styles.chipRow}>
          {participants.map((participant) => (
            <Chip
              key={participant.id}
              label={participant.name}
              selected={paidById === participant.id}
              onPress={() => setPaidById(participant.id)}
            />
          ))}
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <SectionTitle>Dividir entre</SectionTitle>
        <ParticipantPicker participants={participants} selectedIds={splitIds} onToggle={toggleSplit} />
        <PickerActions
          count={splitIds.length}
          total={participants.length}
          onSelectAll={() => setSplitIds(participants.map((p) => p.id))}
          onClear={() => setSplitIds([])}
        />
        {previewShares ? (
          <Text style={[styles.preview, { color: palette.mutedText }]}>≈ {formatBRL(previewShares[0] ?? 0)} para cada</Text>
        ) : null}
      </View>

      <View style={{ gap: 8 }}>
        <SectionTitle>Comprovantes</SectionTitle>
        <View style={styles.photoRow}>
          <Button label="📷 Câmera" variant="secondary" small onPress={askPhotoSource} />
          <Text style={{ color: palette.mutedText, fontSize: 12 }}>ou toque no botão e escolha a galeria</Text>
        </View>
        {savingPhoto ? <Text style={[styles.preview, { color: palette.mutedText }]}>salvando foto…</Text> : null}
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
        <Button label={activity ? 'Salvar alterações' : 'Salvar atividade'} onPress={submit} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preview: { fontSize: 13, fontStyle: 'italic' },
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
