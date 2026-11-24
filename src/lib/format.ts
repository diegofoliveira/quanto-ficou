/** Gera um id único (boa o suficiente para uso local no aparelho). */
export function createId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Formata centavos como moeda brasileira: 123456 -> "R$ 1.234,56" */
export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/** Valor em centavos -> texto pronto para campo em reais (100000 -> "1000" · 100050 -> "1.000,50"). */
export function reaisInputFromCents(cents: number): string {
  const reais = cents / 100;
  return Number.isInteger(reais) ? String(reais) : reais.toLocaleString('pt-BR', { minimumFractionDigits: 2 });
}

/**
 * Interpreta o texto digitado como valor em reais (pt-BR):
 * - "1000"      -> R$ 1.000,00
 * - "1000,50"   -> R$ 1.000,50
 * - "1000.50"   -> R$ 1.000,50
 * - "1.000,50"  -> R$ 1.000,50
 * - "2,5"       -> R$ 2,50
 * - "1.000.000" -> R$ 1.000.000,00 (separador de milhar)
 * Retorna centavos — null quando não dá para entender.
 */
const THOUSANDS_INPUT_RE = /^\d{1,3}([.,]\d{3})+$/;

export function parseMoneyInputToCents(raw: string): number | null {
  const cleaned = raw.replace(/[^\d.,]/g, '');
  if (!cleaned || !/\d/.test(cleaned)) return null;

  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');
  let normalized: string;

  if (lastComma > -1 && lastDot > -1) {
    // o separador que aparece por último é o decimal
    if (lastComma > lastDot) normalized = cleaned.replace(/\./g, '').replace(',', '.');
    else normalized = cleaned.replace(/,/g, '');
  } else if (THOUSANDS_INPUT_RE.test(cleaned)) {
    normalized = cleaned.replace(/[.,]/g, '');
  } else {
    normalized = cleaned.replace(',', '.');
  }

  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0) return null;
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
