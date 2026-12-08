import { eventInviteCode } from './invite';
import { getSupabase } from './supabase';
import { useQuantoFico } from './store';
import type { Activity, AppEvent, Participant, Payment, PaymentProfile } from './types';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface SyncResult {
  ok: boolean;
  error?: string;
  pushed?: number;
  deleted?: number;
  pulled?: number;
}

const nowIso = (): string => new Date().toISOString();
const asIso = (value: unknown): string => (typeof value === 'string' ? value : '');

/** local é mais novo que o servidor? (last-write-wins por linha) */
function isLocalFresher(localUpdatedAt: string | undefined, serverUpdatedAt: string): boolean {
  return (localUpdatedAt ?? '') > (serverUpdatedAt ?? '');
}

function participantRow(participant: Participant): Record<string, unknown> {
  return {
    id: participant.id,
    event_id: participant.eventId,
    user_id: participant.userId ?? null,
    name: participant.name,
    accepts_pix: participant.payment?.acceptsPix ?? false,
    pix_key: participant.payment?.pixKey ?? null,
    accepts_bank: participant.payment?.acceptsBank ?? false,
    bank_name: participant.payment?.bankName ?? null,
    agency: participant.payment?.agency ?? null,
    account: participant.payment?.account ?? null,
    accepts_card: participant.payment?.acceptsCard ?? false,
    updated_at: participant.updatedAt ?? nowIso(),
  };
}

function activityRow(activity: Activity): Record<string, unknown> {
  return {
    id: activity.id,
    event_id: activity.eventId,
    title: activity.title,
    amount_cents: activity.amountCents,
    paid_by: activity.paidByParticipantId,
    date: activity.date,
    created_at: activity.createdAt,
    updated_at: activity.updatedAt ?? nowIso(),
  };
}

function paymentRow(payment: Payment): Record<string, unknown> {
  return {
    id: payment.id,
    event_id: payment.eventId,
    from_participant_id: payment.fromParticipantId,
    to_participant_id: payment.toParticipantId,
    amount_cents: payment.amountCents,
    date: payment.date,
    updated_at: payment.updatedAt ?? nowIso(),
  };
}

function eventRow(event: AppEvent): Record<string, unknown> {
  return {
    id: event.id,
    name: event.name,
    kind: event.kind,
    start_date: event.startDate,
    end_date: event.endDate,
    finalized_at: event.finalizedAt ?? null,
    created_by: undefined, // definido pelo default auth.uid() no insert
    updated_at: event.updatedAt ?? nowIso(),
  };
}

function ownProfileRow(sessionUserId: string): Record<string, unknown> {
  const state = useQuantoFico.getState();
  const own = state.participants.find((participant) => participant.userId === sessionUserId);
  const profile = own?.payment;
  return {
    id: sessionUserId,
    name: own?.name ?? '',
    accepts_pix: profile?.acceptsPix ?? false,
    pix_key: profile?.pixKey ?? null,
    accepts_bank: profile?.acceptsBank ?? false,
    bank_name: profile?.bankName ?? null,
    agency: profile?.agency ?? null,
    account: profile?.account ?? null,
    accepts_card: profile?.acceptsCard ?? false,
    updated_at: own?.updatedAt ?? nowIso(),
  };
}

async function pushEvent(supabase: SupabaseClient, sessionUserId: string, eventId: string): Promise<void> {
  const state = useQuantoFico.getState();
  const event = state.events.find((check) => check.id === eventId);
  if (!event) return;

  const { error: eventError } = await supabase.from('events').upsert(eventRow(event));
  if (eventError) throw new Error(eventError.message);

  const participants = state.participants.filter((participant) => participant.eventId === eventId);
  if (participants.length > 0) {
    const { error } = await supabase.from('participants').upsert(participants.map(participantRow));
    if (error) throw new Error(error.message);
  }

  const activities = state.activities.filter((activity) => activity.eventId === eventId);
  if (activities.length > 0) {
    const { error } = await supabase.from('activities').upsert(activities.map(activityRow));
    if (error) throw new Error(error.message);
  }

  // divisões: substitui inteiro (simples e sem divergência)
  const activityIds = activities.map((activity) => activity.id);
  if (activityIds.length > 0) {
    await supabase.from('activity_splits').delete().in('activity_id', activityIds);
    const splitRows = activities.flatMap((activity) =>
      activity.splitWithParticipantIds.map((participantId) => ({ activity_id: activity.id, participant_id: participantId })),
    );
    if (splitRows.length > 0) {
      const { error } = await supabase.from('activity_splits').upsert(splitRows);
      if (error) throw new Error(error.message);
    }
  }

  const payments = state.payments.filter((payment) => payment.eventId === eventId);
  if (payments.length > 0) {
    const { error } = await supabase.from('payments').upsert(payments.map(paymentRow));
    if (error) throw new Error(error.message);
  }

  // perfil próprio acompanha o push do participante vinculado a esta conta
  await supabase.from('profiles').upsert(ownProfileRow(sessionUserId));
}

async function pullAll(supabase: SupabaseClient): Promise<number> {
  const { data: remoteEvents, error: eventsError } = await supabase
    .from('events')
    .select('*')
    .order('updated_at', { ascending: false });
  if (eventsError) throw new Error(eventsError.message);
  const rows = remoteEvents ?? [];
  if (rows.length === 0) return 0;

  const eventIds = rows.map((row: Record<string, unknown>) => String(row.id));

  const { data: remoteParticipants, error: pError } = await supabase
    .from('participants')
    .select('*')
    .in('event_id', eventIds);
  if (pError) throw new Error(pError.message);

  const { data: remoteActivities, error: aError } = await supabase
    .from('activities')
    .select('*')
    .in('event_id', eventIds);
  if (aError) throw new Error(aError.message);

  const activityIds = (remoteActivities ?? []).map((row: Record<string, unknown>) => String(row.id));

  const { data: remoteSplits } = activityIds.length
    ? await supabase.from('activity_splits').select('*').in('activity_id', activityIds)
    : { data: [] as Record<string, unknown>[] };

  const { data: remotePayments, error: payError } = await supabase
    .from('payments')
    .select('*')
    .in('event_id', eventIds);
  if (payError) throw new Error(payError.message);

  let pulled = 0;

  useQuantoFico.setState((state) => {
    const events = [...state.events];
    const participants = [...state.participants];
    const activities = [...state.activities];
    const payments = [...state.payments];

    const replaceRow = <T extends { id: string }>(collection: T[], row: T): number => {
      const index = collection.findIndex((existing) => existing.id === row.id);
      if (index === -1) {
        collection.unshift(row);
        return 1;
      }
      collection[index] = row;
      return 1;
    };

    for (const raw of rows) {
      const id = String(raw.id);
      const serverUpdatedAt = asIso(raw.updated_at);
      const localEvent = events.find((check) => check.id === id);
      if (localEvent && isLocalFresher(localEvent.updatedAt, serverUpdatedAt)) continue;
      const kind = raw.kind === 'viagem' || raw.kind === 'festa' ? raw.kind : 'outro';
      const mapped: AppEvent = {
        id,
        name: String(raw.name ?? ''),
        kind,
        startDate: raw.start_date ? String(raw.start_date) : null,
        endDate: raw.end_date ? String(raw.end_date) : null,
        createdAt: asIso(raw.updated_at) || nowIso(),
        finalizedAt: raw.finalized_at ? asIso(raw.finalized_at) : null,
        updatedAt: serverUpdatedAt || nowIso(),
      };
      pulled += replaceRow(events, mapped);
    }

    for (const raw of remoteParticipants ?? [] as Record<string, unknown>[]) {
      const id = String(raw.id);
      const eventId = String(raw.event_id);
      if (!eventIds.includes(eventId)) continue;
      const serverUpdatedAt = asIso(raw.updated_at);
      const local = participants.find((check) => check.id === id);
      if (local && isLocalFresher(local.updatedAt, serverUpdatedAt)) continue;
      const mapped: Participant = {
        id,
        eventId,
        name: String(raw.name ?? ''),
        createdAt: asIso(raw.updated_at) || nowIso(),
        payment: {
          acceptsPix: Boolean(raw.accepts_pix),
          pixKey: raw.pix_key ? String(raw.pix_key) : null,
          acceptsBank: Boolean(raw.accepts_bank),
          bankName: raw.bank_name ? String(raw.bank_name) : null,
          agency: raw.agency ? String(raw.agency) : null,
          account: raw.account ? String(raw.account) : null,
          acceptsCard: Boolean(raw.accepts_card),
        },
        userId: raw.user_id ? String(raw.user_id) : null,
        updatedAt: serverUpdatedAt || nowIso(),
      };
      pulled += replaceRow(participants, mapped);
    }

    for (const raw of remoteActivities ?? [] as Record<string, unknown>[]) {
      const id = String(raw.id);
      const eventId = String(raw.event_id);
      const serverUpdatedAt = asIso(raw.updated_at);
      const local = activities.find((check) => check.id === id);
      if (local && isLocalFresher(local.updatedAt, serverUpdatedAt)) continue;
      const splits = (remoteSplits ?? [])
        .filter((split) => String(split.activity_id) === id)
        .map((split) => String(split.participant_id));
      const mapped: Activity = {
        id,
        eventId,
        title: String(raw.title ?? ''),
        amountCents: Number(raw.amount_cents ?? 0),
        paidByParticipantId: String(raw.paid_by ?? ''),
        splitWithParticipantIds: splits,
        receiptUris: [],
        date: asIso(raw.date) || nowIso(),
        createdAt: asIso(raw.created_at) || nowIso(),
        updatedAt: serverUpdatedAt || nowIso(),
      };
      pulled += replaceRow(activities, mapped);
    }

    for (const raw of remotePayments ?? [] as Record<string, unknown>[]) {
      const id = String(raw.id);
      const eventId = String(raw.event_id);
      const serverUpdatedAt = asIso(raw.updated_at);
      const local = payments.find((check) => check.id === id);
      if (local && isLocalFresher(local.updatedAt, serverUpdatedAt)) continue;
      const mapped: Payment = {
        id,
        eventId,
        fromParticipantId: String(raw.from_participant_id ?? ''),
        toParticipantId: String(raw.to_participant_id ?? ''),
        amountCents: Number(raw.amount_cents ?? 0),
        receiptUris: [],
        date: asIso(raw.date) || nowIso(),
        createdAt: asIso(raw.updated_at) || nowIso(),
        updatedAt: serverUpdatedAt || nowIso(),
      };
      pulled += replaceRow(payments, mapped);
    }

    return { events, participants, activities, payments };
  });

  return pulled;
}

/** Sincroniza: primeiro empurra remoções/alterações pendentes, depois puxa o servidor. */
export async function runSync(): Promise<SyncResult> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'Supabase não configurado (.env).' };

  const { data: sessionData } = await supabase.auth.getSession();
  const sessionUserId = sessionData.session?.user.id;
  if (!sessionUserId) return { ok: false, error: 'Entre na sua conta para sincronizar.' };

  try {
    const state = useQuantoFico.getState();

    let deleted = 0;
    for (const pendingDelete of state.pendingDeletes) {
      const { error } = await supabase.from(pendingDelete.table).delete().eq('id', pendingDelete.id);
      if (error) throw new Error(error.message);
      deleted += 1;
    }

    let pushed = 0;
    await supabase.from('profiles').upsert(ownProfileRow(sessionUserId));
    for (const eventId of state.dirtyEvents) {
      await pushEvent(supabase, sessionUserId, eventId);
      pushed += 1;
    }

    useQuantoFico.setState({ dirtyEvents: [], pendingDeletes: [] });

    const pulled = await pullAll(supabase);

    useQuantoFico.setState({ lastSyncAt: nowIso() });
    return { ok: true, pushed, deleted, pulled };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Falha de sincronização.' };
  }
}

/** Registra (idempotente) o convite do evento no servidor e devolve o código. */
export async function registerInviteCode(eventId: string): Promise<{ ok: boolean; code?: string; error?: string }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'Supabase não configurado.' };
  const code = eventInviteCode(eventId);
  const { error } = await supabase.from('event_invites').upsert({ code, event_id: eventId });
  return error ? { ok: false, error: error.message } : { ok: true, code };
}

/** Entra no evento real pelo código do servidor (fase 2). */
export async function joinEventByCode(
  code: string,
  displayName: string,
  profile: PaymentProfile,
): Promise<{ ok: boolean; eventId?: string; error?: string }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'Supabase não configurado.' };
  const { data, error } = await supabase.rpc('join_event_by_code', {
    invite_code: code.toUpperCase().trim(),
    display_name: displayName.trim() || null,
    payment: {
      acceptsPix: profile.acceptsPix,
      pixKey: profile.pixKey,
      acceptsBank: profile.acceptsBank,
      bankName: profile.bankName,
      agency: profile.agency,
      account: profile.account,
      acceptsCard: profile.acceptsCard,
    },
  });
  if (error) return { ok: false, error: error.message };
  const eventId = typeof data === 'string' ? data : (data as { event_id?: string })?.event_id;
  if (!eventId) return { ok: false, error: 'Convite válido, mas o servidor não retornou o evento.' };

  // garante o evento local (o pull seguinte traz o conteúdo), com o perfil vazio
  useQuantoFico.setState((state) => {
    const exists = state.events.some((check) => check.id === eventId);
    if (exists) return {};
    const placeholder: AppEvent = {
      id: eventId,
      name: 'Evento compartilhado',
      kind: 'outro',
      startDate: null,
      endDate: null,
      createdAt: nowIso(),
      finalizedAt: null,
      updatedAt: nowIso(),
    };
    return { events: [placeholder, ...state.events] };
  });

  const result = await runSync();
  if (!result.ok) return { ok: true, eventId, error: result.error };
  return { ok: true, eventId };
}
