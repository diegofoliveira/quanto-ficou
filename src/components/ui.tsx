import type { ReactNode } from 'react';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Palette } from '@/lib/theme';
import { usePalette } from '@/lib/theme';

/** Tela com bordas seguras e scroll vertical. */
export function ScrollScreen({ children }: { children: ReactNode }) {
  const palette = usePalette();
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.safe, { backgroundColor: palette.background }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Tela sem scroll (para telas curtas). */
export function Screen({ children }: { children: ReactNode }) {
  const palette = usePalette();
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.safe, { backgroundColor: palette.background }]}>
      {children}
    </SafeAreaView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const palette = usePalette();
  return <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }, style]}>{children}</View>;
}

export function SectionTitle({ children }: { children: ReactNode }) {
  const palette = usePalette();
  return <Text style={[styles.sectionTitle, { color: palette.mutedText }]}>{children}</Text>;
}

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  small = false,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  small?: boolean;
}) {
  const palette = usePalette();
  const bg =
    variant === 'primary'
      ? palette.primary
      : variant === 'danger'
        ? palette.danger
        : variant === 'secondary'
          ? palette.chip
          : 'transparent';
  const fg =
    variant === 'primary'
      ? palette.primaryText
      : variant === 'danger'
        ? '#FFFFFF'
        : variant === 'secondary'
          ? palette.primary
          : palette.primary;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        small ? styles.buttonSmall : undefined,
        { backgroundColor: bg, opacity: pressed ? 0.75 : 1 },
        disabled ? styles.disabled : undefined,
      ]}
    >
      <Text style={[styles.buttonLabel, { color: fg }, small ? styles.buttonLabelSmall : undefined]}>{label}</Text>
    </Pressable>
  );
}

export function Input({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
  multiline = false,
  hint,
  secure = false,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'numeric' | 'email-address';
  multiline?: boolean;
  hint?: string;
  /** mascara o texto (senhas) com botão para alternar a visibilidade */
  secure?: boolean;
}) {
  const palette = usePalette();
  const [visible, setVisible] = useState(!secure);
  return (
    <View style={styles.inputWrap}>
      <Text style={[styles.label, { color: palette.mutedText }]}>{label}</Text>
      <View style={secure ? styles.inputRow : undefined}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={palette.mutedText}
          keyboardType={keyboardType}
          numberOfLines={multiline ? 3 : 1}
          multiline={multiline}
          secureTextEntry={secure && !visible}
          autoCapitalize={secure ? 'none' : undefined}
          style={[
            styles.input,
            { backgroundColor: palette.card, borderColor: palette.border, color: palette.text },
            multiline ? styles.inputMultiline : undefined,
            secure ? styles.inputFlex : undefined,
          ]}
        />
        {secure ? (
          <Pressable onPress={() => setVisible((check) => !check)} hitSlop={8} style={styles.eyeButton}>
            <Text style={{ fontSize: 18 }}>{visible ? '🙈' : '👁️'}</Text>
          </Pressable>
        ) : null}
      </View>
      {hint ? <Text style={[styles.hint, { color: palette.mutedText }]}>{hint}</Text> : null}
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  color,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  color?: string;
}) {
  const palette = usePalette();
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        { borderColor: palette.border },
        selected ? { backgroundColor: color ?? palette.chip, borderColor: color ?? palette.primary } : undefined,
      ]}
    >
      <Text
        style={[
          styles.chipLabel,
          { color: palette.mutedText },
          selected ? { color: palette.text, fontWeight: '700' } : undefined,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'positive' | 'negative' | 'brand';
}) {
  const palette = usePalette();
  const map: Record<string, { bg: string; fg: string }> = {
    neutral: { bg: palette.chip, fg: palette.mutedText },
    positive: { bg: palette.successSoft, fg: palette.success },
    negative: { bg: palette.dangerSoft, fg: palette.danger },
    brand: { bg: palette.chip, fg: palette.primary },
  };
  const colors = map[tone]!;
  return (
    <View style={[styles.badge, { backgroundColor: colors.bg }]}>
      <Text style={{ color: colors.fg, fontWeight: '700', fontSize: 12 }}>{children}</Text>
    </View>
  );
}

export function EmptyState({ icon, title, message }: { icon: string; title: string; message: string }) {
  const palette = usePalette();
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyIcon}>{icon}</Text>
      <Text style={[styles.emptyTitle, { color: palette.text }]}>{title}</Text>
      <Text style={[styles.emptyMessage, { color: palette.mutedText }]}>{message}</Text>
    </View>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  const palette = usePalette();
  return (
    <View style={[styles.errorBanner, { backgroundColor: palette.dangerSoft }]}>
      <Text style={{ color: palette.danger, fontSize: 14 }}>{message}</Text>
    </View>
  );
}

export function Divider() {
  const palette = usePalette();
  return <View style={[styles.divider, { backgroundColor: palette.border }]} />;
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 16, paddingBottom: 40, gap: 12 },
  card: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 10 },
  sectionTitle: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  button: {
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonSmall: { paddingVertical: 8, paddingHorizontal: 12, alignSelf: 'flex-start' },
  buttonLabel: { fontWeight: '700', fontSize: 16 },
  buttonLabelSmall: { fontSize: 14 },
  disabled: { opacity: 0.5 },
  inputWrap: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600' },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14, fontSize: 16 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  inputFlex: { flex: 1 },
  eyeButton: { padding: 8 },
  inputMultiline: { height: 90, textAlignVertical: 'top' },
  hint: { fontSize: 12 },
  chip: { borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 8, paddingHorizontal: 14 },
  chipLabel: { fontSize: 14, fontWeight: '600' },
  badge: { borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10, alignSelf: 'flex-start' },
  empty: { alignItems: 'center', gap: 6, paddingVertical: 28 },
  emptyIcon: { fontSize: 40 },
  emptyTitle: { fontSize: 16, fontWeight: '700' },
  emptyMessage: { fontSize: 14, textAlign: 'center', maxWidth: 280 },
  errorBanner: { borderRadius: 12, padding: 12 },
  divider: { height: StyleSheet.hairlineWidth, width: '100%' },
});
