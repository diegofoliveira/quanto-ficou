import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { createId } from './format';
import { removeReceipts } from './files';
import type { InvitePayload } from './invite';
import type { Activity, AppEvent, EventKind, Participant, Payment, PendingDelete } from './types';

export type SyncTable = 'events' | 'participants' | 'activities' | 'payments';

interface NewEventInput {
  name: string;
  kind: EventKind;
  startDate: string | null;
  endDate: string | null;
}

interface NewActivityInput {
  eventId: string;
  title: string;
  amountCents: number;
  paidByParticipantId: string;
  splitWithParticipantIds: string[];
  receiptUris: string[];
  date?: string;
}

interface NewPaymentInput {
  eventId: string;
  fromParticipantId: string;
  toParticipantId: string;
  amountCents: number;
  receiptUris: string[];
}

interface QuantoFicoState {
  events: AppEvent[];
  participants: Participant[];
  activities: Activity[];
  payments: Payment[];

  /** eventos com alterações pendentes de push para o Supabase */
  dirtyEvents: string[];
  /** remoções pendentes de propagar ao servidor */
  pendingDeletes: PendingDelete[];
  /** último sync bem-sucedido */
  lastSyncAt: string | null;

  addEvent(input: NewEventInput): AppEvent;
  deleteEvent(id: string): void;
  finalizeEvent(id: string): void;
  reopenEvent(id: string): void;

  addParticipant(eventId: string, name: string): Participant;
  removeParticipant(id: string): void;
  updateParticipant(
    id: string,
    patch: Partial<Pick<Participant, 'name' | 'payment'>>,
  ): Participant | null;

  addActivity(input: NewActivityInput): Activity;
  updateActivity(
    id: string,
    patch: Partial<Pick<Activity, 'title' | 'amountCents' | 'paidByParticipantId' | 'splitWithParticipantIds' | 'receiptUris' | 'date'>>,
  ): void;
  deleteActivity(id: string): void;

  addPayment(input: NewPaymentInput): Payment;
  deletePayment(id: string): void;

  /** importa uma cópia do evento recebida por convite (deep link/texto) */
  importEvent(payload: InvitePayload): AppEvent;

  resetAll(): void;
}

export const useQuantoFico = create<QuantoFicoState>()(
  persist(
    (set) => {
      const nowIso = (): string => new Date().toISOString();
      const withDirty = (eventId: string): ((s: QuantoFicoState) => Partial<QuantoFicoState>) => {
        return (s) => ({
          dirtyEvents: s.dirtyEvents.includes(eventId) ? s.dirtyEvents : [eventId, ...s.dirtyEvents],
        });
      };
      const eventStillExists = (s: QuantoFicoState, eventId: string): boolean =>
        s.events.some((e) => e.id === eventId);

      return {
      events: [],
      participants: [],
      activities: [],
      payments: [],
      dirtyEvents: [],
      pendingDeletes: [],
      lastSyncAt: null,

      addEvent: ({ name, kind, startDate, endDate }) => {
        const event: AppEvent = {
          id: createId(),
          name: name.trim(),
          kind,
          startDate,
          endDate,
          createdAt: nowIso(),
          finalizedAt: null,
          updatedAt: nowIso(),
        };
        set((s) => ({ events: [event, ...s.events], ...withDirty(event.id)(s) }));
        return event;
      },

      finalizeEvent: (id) => {
        set((s) => ({
          events: s.events.map((e) =>
            e.id === id && !e.finalizedAt
              ? { ...e, finalizedAt: nowIso(), updatedAt: nowIso() }
              : e,
          ),
          ...withDirty(id)(s),
        }));
      },

      reopenEvent: (id) => {
        set((s) => ({
          events: s.events.map((e) =>
            e.id === id ? { ...e, finalizedAt: null, updatedAt: nowIso() } : e,
          ),
          ...withDirty(id)(s),
        }));
      },

      deleteEvent: (id) => {
        set((s) => {
          const activityReceipts = s.activities
            .filter((a) => a.eventId === id)
            .flatMap((a) => a.receiptUris);
          const paymentReceipts = s.payments
            .filter((p) => p.eventId === id)
            .flatMap((p) => p.receiptUris);
          const receipts = [...activityReceipts, ...paymentReceipts];
          if (receipts.length > 0) void removeReceipts(receipts);
          return {
            events: s.events.filter((e) => e.id !== id),
            participants: s.participants.filter((p) => p.eventId !== id),
            activities: s.activities.filter((a) => a.eventId !== id),
            payments: s.payments.filter((p) => p.eventId !== id),
            pendingDeletes: [...s.pendingDeletes, { table: 'events' as const, id }],
          };
        });
      },

      addParticipant: (eventId, name) => {
        const participant: Participant = {
          id: createId(),
          eventId,
          name: name.trim(),
          createdAt: nowIso(),
          updatedAt: nowIso(),
        };
        set((s) => ({ participants: [...s.participants, participant], ...withDirty(eventId)(s) }));
        return participant;
      },

      removeParticipant: (id) => {
        set((s) => {
          const participant = s.participants.find((p) => p.id === id);
          return {
            participants: s.participants.filter((p) => p.id !== id),
            pendingDeletes:
              participant && eventStillExists(s, participant.eventId)
                ? [...s.pendingDeletes, { table: 'participants' as const, id }]
                : s.pendingDeletes,
          };
        });
      },

      updateParticipant: (id, patch) => {
        let updated: Participant | null = null;
        set((s) => {
          const target = s.participants.find((p) => p.id === id);
          return {
            participants: s.participants.map((p) => {
              if (p.id !== id) return p;
              updated = { ...p, ...patch, updatedAt: nowIso() };
              return updated;
            }),
            ...(target ? withDirty(target.eventId)(s) : {}),
          };
        });
        return updated;
      },

      addActivity: ({
        eventId,
        title,
        amountCents,
        paidByParticipantId,
        splitWithParticipantIds,
        receiptUris,
        date,
      }) => {
        const activity: Activity = {
          id: createId(),
          eventId,
          title: title.trim(),
          amountCents,
          paidByParticipantId,
          splitWithParticipantIds,
          receiptUris,
          date: date ?? nowIso(),
          createdAt: nowIso(),
          updatedAt: nowIso(),
        };
        set((s) => ({ activities: [activity, ...s.activities], ...withDirty(eventId)(s) }));
        return activity;
      },

      updateActivity: (id, patch) => {
        set((s) => {
          const target = s.activities.find((a) => a.id === id);
          return {
            activities: s.activities.map((a) => {
              if (a.id !== id) return a;
              return { ...a, ...patch, updatedAt: nowIso() };
            }),
            ...(target ? withDirty(target.eventId)(s) : {}),
          };
        });
      },

      deleteActivity: (id) => {
        set((s) => {
          const activity = s.activities.find((a) => a.id === id);
          if (activity && activity.receiptUris.length > 0) {
            void removeReceipts(activity.receiptUris);
          }
          return {
            activities: s.activities.filter((a) => a.id !== id),
            pendingDeletes:
              activity && eventStillExists(s, activity.eventId)
                ? [...s.pendingDeletes, { table: 'activities' as const, id }]
                : s.pendingDeletes,
          };
        });
      },

      addPayment: ({ eventId, fromParticipantId, toParticipantId, amountCents, receiptUris }) => {
        const payment: Payment = {
          id: createId(),
          eventId,
          fromParticipantId,
          toParticipantId,
          amountCents,
          receiptUris,
          date: nowIso(),
          createdAt: nowIso(),
          updatedAt: nowIso(),
        };
        set((s) => ({ payments: [payment, ...s.payments], ...withDirty(eventId)(s) }));
        return payment;
      },

      deletePayment: (id) => {
        set((s) => {
          const payment = s.payments.find((p) => p.id === id);
          if (payment && payment.receiptUris.length > 0) {
            void removeReceipts(payment.receiptUris);
          }
          return {
            payments: s.payments.filter((p) => p.id !== id),
            pendingDeletes:
              payment && eventStillExists(s, payment.eventId)
                ? [...s.pendingDeletes, { table: 'payments' as const, id }]
                : s.pendingDeletes,
          };
        });
      },

      importEvent: (payload) => {
        const eventId = createId();
        const now = nowIso();
        const participantIds = payload.ps.map(() => createId());
        const newParticipants: Participant[] = payload.ps.map((name, index) => ({
          id: participantIds[index]!,
          eventId,
          name: name.trim(),
          createdAt: now,
          updatedAt: now,
        }));
        const newActivities: Activity[] = payload.a.map(([title, amountCents, payerIdx, splitIdx, date]) => ({
          id: createId(),
          eventId,
          title: (title ?? '').trim(),
          amountCents: Number.isFinite(amountCents) ? amountCents : 0,
          paidByParticipantId: participantIds[payerIdx] ?? '',
          splitWithParticipantIds: splitIdx.flatMap((index) => (participantIds[index] ? [participantIds[index]!] : [])),
          receiptUris: [],
          date: date ?? now,
          createdAt: now,
          updatedAt: now,
        }));
        const event: AppEvent = {
          id: eventId,
          name: payload.n.trim(),
          kind: payload.k,
          startDate: payload.s,
          endDate: payload.e,
          createdAt: now,
          finalizedAt: null,
          updatedAt: now,
        };
        set((s) => ({
          events: [event, ...s.events],
          participants: [...s.participants, ...newParticipants],
          activities: [...s.activities, ...newActivities],
          ...withDirty(event.id)(s),
        }));
        return event;
      },

      resetAll: () => {
        set((s) => {
          const receipts = [
            ...s.activities.flatMap((a) => a.receiptUris),
            ...s.payments.flatMap((p) => p.receiptUris),
          ];
          if (receipts.length > 0) void removeReceipts(receipts);
          return { events: [], participants: [], activities: [], payments: [], dirtyEvents: [], pendingDeletes: [] };
        });
      },
      };
    },
    {
      name: 'quanto-fico-state',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        events: s.events,
        participants: s.participants,
        activities: s.activities,
        payments: s.payments,
        dirtyEvents: s.dirtyEvents,
        pendingDeletes: s.pendingDeletes,
        lastSyncAt: s.lastSyncAt,
      }),
    },
  ),
);
