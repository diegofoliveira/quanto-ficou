/** Gera um id único (boa o suficiente para uso local no aparelho). */
export function createId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Formata centavos como moeda brasileira: 123456 -> "R$ 1.234,56" */
export function formatBRL(cents: number): string {
  return cents.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/**
 * Converte texto digitado para centavos.
 * Aceita "1.234,56", "1234.56", "1234,56", "1.234, 560" etc.
 * Retorna 0 quando não dá para entender o valor.
 */
export function parseMoneyToCents(raw: string): number {
  const cleaned = raw.replace(/[^\d.,]/g, '');
  if (!cleaned) return 0;

  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');
  let normalized = cleaned;

  if (lastComma > -1 && lastDot > -1) {
    // quem aparecer por último é o separador decimal
    normalized =
      lastComma > lastDot ? cleaned.replace(/\./g, '').replace(',', '.') : cleaned.replace(/,/g, '');
  } else if (lastComma > -1) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  }

  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value * 100);
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** 'YYYY-MM-DD' -> 'DD/MM/AAAA' */
export function formatDateBR(iso: string): string {
  const m = iso.match(ISO_DATE_RE);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

/** Valida e converte 'DD/MM/AAAA' -> 'YYYY-MM-DD'; null se inválido. */
export function parseDateBRToISO(raw: string): string | null {
  const m = raw.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Texto amigável do período do evento. */
export function formatPeriod(start: string | null, end: string | null): string | null {
  if (start && end) return `${formatDateBR(start)} – ${formatDateBR(end)}`;
  if (start) return `de ${formatDateBR(start)}`;
  if (end) return `até ${formatDateBR(end)}`;
  return null;
}
