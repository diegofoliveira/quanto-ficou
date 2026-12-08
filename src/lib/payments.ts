import type { PaymentProfile } from './types';

export type { PaymentProfile };

export type PixType = 'cpf' | 'telefone' | 'email' | 'aleatória';

const PIX_TYPE_LABEL: Record<PixType, string> = {
  cpf: 'CPF',
  telefone: 'telefone',
  email: 'e-mail',
  'aleatória': 'chave aleatória',
};

export function pixTypeLabel(type: PixType): string {
  return PIX_TYPE_LABEL[type]!;
}

export function emptyPaymentProfile(): PaymentProfile {
  return {
    acceptsPix: false,
    pixKey: null,
    acceptsBank: false,
    bankName: null,
    agency: null,
    account: null,
    acceptsCard: false,
  };
}

export function defaultJoiningProfile(): PaymentProfile {
  return { ...emptyPaymentProfile(), acceptsPix: true };
}

export function normalizeDigits(str: string): string {
  return str.replace(/\D/g, '');
}

export function isValidCpf(cpf: string): boolean {
  const digits = normalizeDigits(cpf);
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i += 1) sum += Number(digits[i]!) * (10 - i);
  let check = 11 - (sum % 11);
  if (check >= 10) check = 0;
  if (Number(digits[9]!) !== check) return false;
  sum = 0;
  for (let i = 0; i < 10; i += 1) sum += Number(digits[i]!) * (11 - i);
  check = 11 - (sum % 11);
  if (check >= 10) check = 0;
  return Number(digits[10]!) === check;
}

/** Detecta o tipo da chave Pix pelo formato (cópia de banco, colado à mão etc.). */
export function detectPixType(key: string): PixType | null {
  const trimmed = (key ?? '').trim();
  if (!trimmed) return null;

  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return 'email';

  const digits = normalizeDigits(trimmed);

  // telefone internacional: +55...
  if (trimmed.startsWith('+') && /^55\d{10,11}$/.test(digits)) return 'telefone';
  // prefixo 55 explícito
  if (/^55\d{10,11}$/.test(digits)) return 'telefone';
  // formato clássico de CPF pontuado (antes das marcações de telefone!)
  if (/^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(trimmed)) return 'cpf';
  // UUID gerado pelo banco = chave aleatória
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed)) return 'aleatória';
  if (/^[0-9a-f-]{32,36}$/i.test(trimmed) && digits.length >= 30) return 'aleatória';
  // parênteses são marcação inequívoca de telefone: (11) 3232-1010
  if (/\(|\)/.test(trimmed) && (digits.length === 10 || digits.length === 11)) return 'telefone';
  // 11 dígitos "puros": CPF somente se os dígitos verificadores baterem,
  // senão assume telefone (celular com DDD)
  if (digits.length === 11) return isValidCpf(trimmed) ? 'cpf' : 'telefone';
  if (digits.length === 10) return 'telefone';
  return 'aleatória';
}

/** Primeiro erro de validação do perfil — null quando está tudo certo. */
export function validateProfile(profile: PaymentProfile): string | null {
  if (profile.acceptsPix && !profile.pixKey?.trim()) {
    return 'Informe a chave Pix (ou desative o Pix).';
  }
  if (profile.acceptsBank && (!profile.bankName?.trim() || !profile.agency?.trim() || !profile.account?.trim())) {
    return 'Preencha banco, agência e conta (ou desative a conta bancária).';
  }
  return null;
}

/** Texto curto "como receber": ex. "Pix: 123... (CPF) · Banco X ag. 12 conta 345". */
export function describeProfile(profile?: PaymentProfile | null): string | null {
  if (!profile) return null;
  const parts: string[] = [];
  if (profile.acceptsPix) {
    const type = profile.pixKey ? detectPixType(profile.pixKey) : null;
    parts.push(
      profile.pixKey?.trim()
        ? `Pix: ${profile.pixKey.trim()} (${type ? pixTypeLabel(type) : 'chave aleatória'})`
        : 'Pix (chave a informar)',
    );
  }
  if (profile.acceptsBank) {
    const bank = profile.bankName?.trim() || 'banco';
    const agency = profile.agency?.trim();
    const account = profile.account?.trim();
    parts.push(`${bank}${agency ? `, ag. ${agency}` : ''}${account ? `, conta ${account}` : ''}`);
  }
  if (profile.acceptsCard) parts.push('aceita cartão');
  return parts.length ? parts.join(' · ') : null;
}
