export type EventKind = 'viagem' | 'festa' | 'outro';

export const EVENT_KINDS: { value: EventKind; label: string; icon: string }[] = [
  { value: 'viagem', label: 'Viagem', icon: '🧳' },
  { value: 'festa', label: 'Festa', icon: '🎉' },
  { value: 'outro', label: 'Outro', icon: '📌' },
];

export interface AppEvent {
  id: string;
  name: string;
  kind: EventKind;
  /** 'YYYY-MM-DD' ou null */
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
  /** ISO — momento do fechamento do evento; ausente/null = aberto */
  finalizedAt?: string | null;
  /** última alteração local (usada na sincronização, last-write-wins) */
  updatedAt?: string;
}

export interface PaymentProfile {
  /** aceita/recebe via Pix */
  acceptsPix: boolean;
  /** chave Pix (cpf, telefone, e-mail ou aleatória) */
  pixKey: string | null;
  /** aceita/recebe transferência bancária */
  acceptsBank: boolean;
  bankName: string | null;
  agency: string | null;
  account: string | null;
  /** aceita/recebe cartão (débito/crédito) */
  acceptsCard: boolean;
}

export interface Participant {
  id: string;
  eventId: string;
  name: string;
  createdAt: string;
  /** como a pessoa recebe dinheiro — opcional até configurar */
  payment?: PaymentProfile | null;
  /** conta logada vinculada a este participante (fase 2) */
  userId?: string | null;
  updatedAt?: string;
}

export interface Activity {
  id: string;
  eventId: string;
  title: string;
  /** valor total em centavos (evita erros de ponto flutuante) */
  amountCents: number;
  paidByParticipantId: string;
  /** quem divide a conta (participantes do evento) */
  splitWithParticipantIds: string[];
  /** uris locais das fotos dos comprovantes */
  receiptUris: string[];
  date: string; // ISO
  createdAt: string;
  updatedAt?: string;
}

export interface Payment {
  id: string;
  eventId: string;
  /** quem pagou */
  fromParticipantId: string;
  /** quem recebeu */
  toParticipantId: string;
  amountCents: number;
  /** comprovantes do pagamento (pix, print, recibo...) */
  receiptUris: string[];
  date: string; // ISO
  createdAt: string;
  updatedAt?: string;
}

/** remoção local pendente de propagar ao servidor na sincronização */
export interface PendingDelete {
  table: 'events' | 'participants' | 'activities' | 'payments';
  id: string;
}

export const eventKindLabel = (event: AppEvent): string => {
  const found = EVENT_KINDS.find((k) => k.value === event.kind);
  return found ? `${found.icon} ${found.label}` : '📌 Outro';
};
