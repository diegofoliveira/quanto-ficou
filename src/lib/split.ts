import type { Activity, Participant } from './types';

/** Divide um total em centavos em `count` partes iguais, sem perder centavos. */
export function allocateShares(totalCents: number, count: number): number[] {
  if (count <= 0) return [];
  const base = Math.floor(totalCents / count);
  const remainder = totalCents % count;
  return Array.from({ length: count }, (_, i) => base + (i < remainder ? 1 : 0));
}

export interface Balance {
  participantId: string;
  name: string;
  paidCents: number;
  shareCents: number;
  /** > 0: precisa receber; < 0: precisa pagar; 0: em dia */
  netCents: number;
}

/** Saldo de cada participante no evento: o que pagou menos o que "consome". */
export function computeBalances(participants: Participant[], activities: Activity[]): Balance[] {
  const paid = new Map<string, number>();
  const share = new Map<string, number>();
  for (const p of participants) {
    paid.set(p.id, 0);
    share.set(p.id, 0);
  }
  for (const a of activities) {
    const currentPaid = paid.get(a.paidByParticipantId);
    if (currentPaid !== undefined) {
      paid.set(a.paidByParticipantId, currentPaid + a.amountCents);
    }
    const shares = allocateShares(a.amountCents, a.splitWithParticipantIds.length);
    a.splitWithParticipantIds.forEach((pid, i) => {
      const currentShare = share.get(pid);
      if (currentShare !== undefined) {
        const extra = shares[i] ?? 0;
        share.set(pid, currentShare + extra);
      }
    });
  }
  return participants.map((p) => {
    const paidCents = paid.get(p.id) ?? 0;
    const shareCents = share.get(p.id) ?? 0;
    return { participantId: p.id, name: p.name, paidCents, shareCents, netCents: paidCents - shareCents };
  });
}

export interface Settlement {
  fromId: string;
  toId: string;
  amountCents: number;
}

/** Sugestão simples de acerto: quem deve paga a quem recebe (greedy). */
export function computeSettlements(balances: Balance[]): Settlement[] {
  const debtors = balances
    .filter((b) => b.netCents < 0)
    .map((b) => ({ id: b.participantId, amount: -b.netCents }))
    .sort((a, b) => b.amount - a.amount);
  const creditors = balances
    .filter((b) => b.netCents > 0)
    .map((b) => ({ id: b.participantId, amount: b.netCents }))
    .sort((a, b) => b.amount - a.amount);

  const out: Settlement[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i]!.amount, creditors[j]!.amount);
    if (amount > 0) out.push({ fromId: debtors[i]!.id, toId: creditors[j]!.id, amountCents: amount });
    debtors[i]!.amount -= amount;
    creditors[j]!.amount -= amount;
    if (debtors[i]!.amount === 0) i += 1;
    if (creditors[j]!.amount === 0) j += 1;
  }
  return out;
}

export interface StatementLine {
  activityId: string;
  date: string;
  title: string;
  /** quanto a pessoa PÔS na atividade (se pagou por ela) */
  inCents: number;
  /** a parte da pessoa nessa atividade (quando ela divide a conta) */
  outCents: number;
  /** saldo acumulado do extrato até linha */
  balanceCents: number;
}

export interface Statement {
  participantId: string;
  lines: StatementLine[];
  totalInCents: number;
  totalOutCents: number;
  /** = entradas - saídas = o saldo final (igual ao netCents das balances) */
  finalCents: number;
}

/** Extrato individual de uma pessoa: onde pagou, o que consome e o saldo correndo. */
export function computeStatement(participantId: string, activities: Activity[]): Statement {
  const inOrder = [...activities].sort((a, b) =>
    a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt),
  );

  const lines: StatementLine[] = [];
  let balance = 0;
  for (const activity of inOrder) {
    const isPayer = activity.paidByParticipantId === participantId;
    const splitIndex = activity.splitWithParticipantIds.indexOf(participantId);
    const inCents = isPayer ? activity.amountCents : 0;
    const outCents =
      splitIndex >= 0
        ? (allocateShares(activity.amountCents, activity.splitWithParticipantIds.length)[splitIndex] ?? 0)
        : 0;
    if (!isPayer && splitIndex < 0) continue; // atividade nem envolve essa pessoa
    balance += inCents - outCents;
    lines.push({
      activityId: activity.id,
      date: activity.date,
      title: activity.title,
      inCents,
      outCents,
      balanceCents: balance,
    });
  }

  const totalInCents = lines.reduce((sum, line) => sum + line.inCents, 0);
  const totalOutCents = lines.reduce((sum, line) => sum + line.outCents, 0);
  return {
    participantId,
    lines,
    totalInCents,
    totalOutCents,
    finalCents: totalInCents - totalOutCents,
  };
}
