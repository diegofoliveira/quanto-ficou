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
}

export interface Participant {
  id: string;
  eventId: string;
  name: string;
  createdAt: string;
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
}

export const eventKindLabel = (event: AppEvent): string => {
  const found = EVENT_KINDS.find((k) => k.value === event.kind);
  return found ? `${found.icon} ${found.label}` : '📌 Outro';
};
