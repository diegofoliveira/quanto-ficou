import type { Activity, AppEvent, EventKind, Participant } from './types';

/**
 * Convite offline: o evento viaja inteiro dentro do link (base64url compacto).
 * Quem recebe importa uma CÓPIA do evento no próprio celular.
 * Comprovantes (fotos) não viajam — eles dependem de sincronização (fase 2).
 */

export interface InvitePayload {
  v: 1;
  n: string; // nome do evento
  k: EventKind;
  s: string | null; // início (YYYY-MM-DD)
  e: string | null; // fim (YYYY-MM-DD)
  ps: string[]; // nomes dos participantes
  a: [string, number, number, number[], string?][]; // [título, centavos, índice de quem pagou, índices de quem divide, data?]
}

const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem I, O, 0, 1 (fáceis de confundir)

function utf8Encode(str: string): number[] {
  const escaped = encodeURIComponent(str);
  const bytes: number[] = [];
  for (let i = 0; i < escaped.length; i += 1) {
    const char = escaped[i];
    if (char !== undefined) {
      if (char === '%') {
        bytes.push(parseInt(escaped.slice(i + 1, i + 3), 16));
        i += 2;
      } else {
        bytes.push(char.charCodeAt(0));
      }
    }
  }
  return bytes;
}

function utf8Decode(bytes: number[]): string {
  const hex = bytes.map((byte) => `%${byte.toString(16).padStart(2, '0')}`).join('');
  return decodeURIComponent(hex);
}

export function base64UrlEncode(str: string): string {
  const bytes = utf8Encode(str);
  let output = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0;
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    const has1 = b1 !== undefined;
    const has2 = b2 !== undefined;
    const first = b0 >> 2;
    const second = ((b0 & 3) << 4) | (has1 ? (b1! >> 4) : 0);
    const third = has1 ? ((b1! & 15) << 2) | (has2 ? b2! >> 6 : 0) : 64;
    const fourth = has2 ? b2! & 63 : 64;
    output += B64_ALPHABET[first]!;
    output += B64_ALPHABET[second]!;
    if (third !== 64) output += B64_ALPHABET[third]!;
    if (fourth !== 64) output += B64_ALPHABET[fourth]!;
  }
  return output;
}

export function base64UrlDecode(token: string): string {
  const clean = token.replace(/[^A-Za-z0-9-_]/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const chunk = clean.slice(i, i + 4);
    let buffer = 0;
    let bits = 0;
    for (const char of chunk) {
      const index = B64_ALPHABET.indexOf(char);
      if (index < 0) throw new Error('token inválido');
      buffer = (buffer << 6) | index;
      bits += 6;
    }
    while (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 255);
    }
  }
  return utf8Decode(bytes);
}

/** Código curto e estável a partir do id do evento (ex.: "7HK2M4"). */
export function eventInviteCode(eventId: string): string {
  // FNV-1a para espalhar bem ids parecidos (xor composto vira int32 com sinal:
  // por isso cada operação é normalizada com >>> 0)
  let hash = 2166136261;
  for (let i = 0; i < eventId.length; i += 1) {
    hash ^= eventId.charCodeAt(i);
    hash = (hash * 16777619) >>> 0;
    hash = (hash ^ (hash >>> 13)) >>> 0;
  }
  // finalizador estilo xxHash: Math.imul = multiplicação inteira de 32 bits exata
  // (evita estouro de precisão do double em multiplicações grandes).
  // XOR composto (^=) devolve int32 com sinal — todo XOR é normalizado com >>> 0.
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    hash = (hash + 2654435769) >>> 0;
    hash = (hash ^ (hash >>> 15)) >>> 0;
    hash = Math.imul(hash, 2246822519) >>> 0;
    hash = (hash ^ (hash >>> 13)) >>> 0;
    hash = Math.imul(hash, 3266489917) >>> 0;
    hash = (hash ^ (hash >>> 16)) >>> 0;
    code += INVITE_ALPHABET[hash % INVITE_ALPHABET.length]!;
  }
  return code;
}

export interface BuiltInvite {
  code: string;
  link: string;
  text: string;
  payload: InvitePayload;
  token: string;
}

export function buildInvite(
  event: AppEvent,
  participants: Participant[],
  activities: Activity[],
): BuiltInvite {
  const indexById = new Map(participants.map((p, index) => [p.id, index]));
  const payload: InvitePayload = {
    v: 1,
    n: event.name,
    k: event.kind,
    s: event.startDate,
    e: event.endDate,
    ps: participants.map((p) => p.name),
    a: activities.map((activity) => [
      activity.title,
      activity.amountCents,
      indexById.get(activity.paidByParticipantId) ?? 0,
      activity.splitWithParticipantIds.flatMap((pid) => (indexById.has(pid) ? [indexById.get(pid)!] : [])),
      activity.date,
    ]),
  };

  const token = base64UrlEncode(JSON.stringify(payload));
  // com domínio público configurado (EXPO_PUBLIC_SITE_URL) o convite vira link HTTPS —
  // abre direto no WhatsApp e mostra o app na web; sem domínio usa o scheme nativo.
  const siteUrl = process.env.EXPO_PUBLIC_SITE_URL?.replace(/\/$/, '');
  const link = siteUrl ? `${siteUrl}/convite?d=${token}` : `quanto-fico://convite?d=${token}`;
  const code = eventInviteCode(event.id);
  const text = [
    `🎉 Você está convidado para o evento "${event.name}"!`,
    '🤝 Abra no app Quanto Fico:',
    '',
    link,
    '',
    `Código do convite: ${code}`,
    '(se o link não abrir, copie e cole o texto na tela "Entrar por convite" do app)',
  ].join('\n');

  return { code, link, text, payload, token };
}

/** Extrae o token de onde o usuário colar: no link pronto, no texto inteiro ou só o token. */
export function parseInviteToken(input: string): string | null {
  const match = input.match(/[?&]d=([A-Za-z0-9_-]+)/);
  const direct = match ? match[1] : input.trim().replace(/[^A-Za-z0-9-_]/g, '');
  return direct && direct.length >= 8 ? direct : null;
}

export function parseInvite(payload: string): InvitePayload | null {
  try {
    const token = parseInviteToken(payload);
    if (!token) return null;
    const decoded = JSON.parse(base64UrlDecode(token)) as InvitePayload;
    if (
      decoded === null ||
      typeof decoded !== 'object' ||
      decoded.v !== 1 ||
      typeof decoded.n !== 'string' ||
      !Array.isArray(decoded.ps) ||
      !Array.isArray(decoded.a)
    ) {
      return null;
    }
    if (!['viagem', 'festa', 'outro'].includes(decoded.k)) return null;
    return decoded;
  } catch {
    return null;
  }
}
