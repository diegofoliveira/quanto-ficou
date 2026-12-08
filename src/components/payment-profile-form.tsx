import { StyleSheet, Switch, Text, View } from 'react-native';

import { Input, SectionTitle } from '@/components/ui';
import { detectPixType, pixTypeLabel } from '@/lib/payments';
import type { PaymentProfile } from '@/lib/payments';
import { usePalette } from '@/lib/theme';

interface Props {
  name: string;
  onNameChange: (text: string) => void;
  nameLabel?: string;
  profile: PaymentProfile;
  onProfileChange: (profile: PaymentProfile) => void;
}

/** Formulário de perfil de pagamento: nome + Pix (chave) + conta bancária + cartão. */
export function PaymentProfileForm({ name, onNameChange, nameLabel, profile, onProfileChange }: Props) {
  const palette = usePalette();
  const setField = <K extends keyof PaymentProfile>(key: K, value: PaymentProfile[K]): void => {
    onProfileChange({ ...profile, [key]: value });
  };

  const pixType = profile.pixKey ? detectPixType(profile.pixKey) : null;

  return (
    <View style={{ gap: 12 }}>
      <Input label={nameLabel ?? 'Nome'} value={name} onChangeText={onNameChange} placeholder="ex.: Ana" />

      <View style={{ gap: 8 }}>
        <SectionTitle>Meios de pagamento que aceita</SectionTitle>

        <View style={styles.toggleRow}>
          <Text style={[styles.toggleLabel, { color: palette.text }]}>Pix</Text>
          <Switch
            value={profile.acceptsPix}
            onValueChange={(value) => setField('acceptsPix', value)}
            trackColor={{ false: palette.border, true: palette.primary }}
            thumbColor="#FFFFFF"
          />
        </View>
        {profile.acceptsPix ? (
          <View style={{ gap: 6 }}>
            <Input
              label="Chave Pix"
              value={profile.pixKey ?? ''}
              onChangeText={(text) => setField('pixKey', text)}
              placeholder="CPF, celular, e-mail ou chave aleatória"
            />
            <Text style={[styles.caption, { color: palette.mutedText }]}>
              tipo detectado: {pixType ? pixTypeLabel(pixType) : '—'} (CPF, telefone, e-mail ou chave aleatória)
            </Text>
          </View>
        ) : null}

        <View style={styles.toggleRow}>
          <Text style={[styles.toggleLabel, { color: palette.text }]}>Conta bancária</Text>
          <Switch
            value={profile.acceptsBank}
            onValueChange={(value) => setField('acceptsBank', value)}
            trackColor={{ false: palette.border, true: palette.primary }}
            thumbColor="#FFFFFF"
          />
        </View>
        {profile.acceptsBank ? (
          <View style={{ gap: 6 }}>
            <Input label="Banco" value={profile.bankName ?? ''} onChangeText={(text) => setField('bankName', text)} placeholder="ex.: Nubank" />
            <Input label="Agência" value={profile.agency ?? ''} onChangeText={(text) => setField('agency', text)} placeholder="ex.: 0001" keyboardType="numeric" />
            <Input label="Conta (com dígito)" value={profile.account ?? ''} onChangeText={(text) => setField('account', text)} placeholder="ex.: 12345678-9" />
          </View>
        ) : null}

        <View style={styles.toggleRow}>
          <Text style={[styles.toggleLabel, { color: palette.text }]}>Cartão (débito/crédito)</Text>
          <Switch
            value={profile.acceptsCard}
            onValueChange={(value) => setField('acceptsCard', value)}
            trackColor={{ false: palette.border, true: palette.primary }}
            thumbColor="#FFFFFF"
          />
        </View>
      </View>

      <Text style={[styles.caption, { color: palette.mutedText }]}>
        Esses dados aparecem para quem precisa te pagar, no relatório e ao registrar um pagamento.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  caption: { fontSize: 13 },
  toggleLabel: { fontSize: 16, fontWeight: '600', flexShrink: 1 },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 6,
  },
});
