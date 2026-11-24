import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import type { Palette } from '@/lib/theme';
import { usePalette } from '@/lib/theme';
import type { Participant } from '@/lib/types';

/** Lista de participantes com seleção (múltipla para divisão, única para "quem pagou"). */
export function ParticipantPicker({
  participants,
  selectedIds,
  onToggle,
  single = false,
}: {
  participants: Participant[];
  selectedIds: string[];
  onToggle: (id: string) => void;
  single?: boolean;
}) {
  const palette = usePalette();
  return (
    <View style={styles.wrap}>
      {participants.map((p) => {
        const selected = selectedIds.includes(p.id);
        return (
          <Pressable
            key={p.id}
            onPress={() => onToggle(p.id)}
            style={({ pressed }) => [
              styles.row,
              { backgroundColor: palette.card, borderColor: palette.border },
              selected ? { borderColor: palette.primary, backgroundColor: palette.chip } : undefined,
              pressed ? { opacity: 0.8 } : undefined,
            ]}
          >
            <View style={[styles.check, { borderColor: palette.border }, selected ? { borderColor: palette.primary } : undefined]}>
              {selected ? <Text style={{ color: single === false ? palette.primary : palette.primary, fontWeight: '900' }}>✓</Text> : null}
            </View>
            <Text style={[styles.name, { color: palette.text }]}>{p.name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function PickerActions({
  onSelectAll,
  onClear,
  count,
  total,
}: {
  onSelectAll: () => void;
  onClear: () => void;
  count: number;
  total: number;
}) {
  const palette = usePalette();
  return (
    <View style={styles.actions}>
      <Text style={{ color: palette.mutedText, fontSize: 13 }}>
        {count} de {total} selecionados
      </Text>
      <View style={styles.actionsButtons}>
        <Button label="Todos" variant="ghost" small onPress={onSelectAll} />
        <Button label="Ninguém" variant="ghost" small onPress={onClear} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 12,
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontSize: 16, fontWeight: '600', flexShrink: 1 },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  actionsButtons: { flexDirection: 'row', gap: 4 },
});
