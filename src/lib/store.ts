import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { createId } from './format';
import { removeReceipts } from './files';
import type { InvitePayload } from './invite';
import type { Activity, AppEvent, EventKind, Participant, Payment } from './types';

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
    (set) => ({
      events: [],
      participants: [],
      activities: [],
      payments: [],

      addEvent: ({ name, kind, startDate, endDate }) => {
        const event: AppEvent = {
          id: createId(),
          name: name.trim(),
          kind,
          startDate,
          endDate,
          createdAt: new Date().toISOString(),
          finalizedAt: null,
        };
        set((s) => ({ events: [event, ...s.events] }));
        return event;
      },

      finalizeEvent: (id) => {
        set((s) => ({
          events: s.events.map((e) =>
            e.id === id && !e.finalizedAt ? { ...e, finalizedAt: new Date().toISOString() } : e,
          ),
        }));
      },

      reopenEvent: (id) => {
        set((s) => ({
          events: s.events.map((e) => (e.id === id ? { ...e, finalizedAt: null } : e)),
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
          };
        });
      },

      addParticipant: (eventId, name) => {
        const participant: Participant = {
          id: createId(),
          eventId,
          name: name.trim(),
          createdAt: new Date().toISOString(),
        };
        set((s) => ({ participants: [...s.participants, participant] }));
        return participant;
      },

      removeParticipant: (id) => {
        set((s) => ({
          participants: s.participants.filter((p) => p.id !== id),
        }));
      },

      updateParticipant: (id, patch) => {
        let updated: Participant | null = null;
        set((s) => ({
          participants: s.participants.map((p) => {
            if (p.id !== id) return p;
            updated = { ...p, ...patch };
            return updated;
          }),
        }));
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
          date: date ?? new Date().toISOString(),
          createdAt: new Date().toISOString(),
        };
        set((s) => ({ activities: [activity, ...s.activities] }));
        return activity;
      },

      updateActivity: (id, patch) => {
        set((s) => ({
          activities: s.activities.map((a) => (a.id === id ? { ...a, ...patch } : a)),
        }));
      },

      deleteActivity: (id) => {
        set((s) => {
          const activity = s.activities.find((a) => a.id === id);
          if (activity && activity.receiptUris.length > 0) {
            void removeReceipts(activity.receiptUris);
          }
          return { activities: s.activities.filter((a) => a.id !== id) };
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
          date: new Date().toISOString(),
          createdAt: new Date().toISOString(),
        };
        set((s) => ({ payments: [payment, ...s.payments] }));
        return payment;
      },

      deletePayment: (id) => {
        set((s) => {
          const payment = s.payments.find((p) => p.id === id);
          if (payment && payment.receiptUris.length > 0) {
            void removeReceipts(payment.receiptUris);
          }
          return { payments: s.payments.filter((p) => p.id !== id) };
        });
      },

      importEvent: (payload) => {
        const eventId = createId();
        const now = new Date().toISOString();
        const participantIds = payload.ps.map(() => createId());
        const newParticipants: Participant[] = payload.ps.map((name, index) => ({
          id: participantIds[index]!,
          eventId,
          name: name.trim(),
          createdAt: now,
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
        }));
        const event: AppEvent = {
          id: eventId,
          name: payload.n.trim(),
          kind: payload.k,
          startDate: payload.s,
          endDate: payload.e,
          createdAt: now,
          finalizedAt: null,
        };
        set((s) => ({
          events: [event, ...s.events],
          participants: [...s.participants, ...newParticipants],
          activities: [...s.activities, ...newActivities],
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
          return { events: [], participants: [], activities: [], payments: [] };
        });
      },
    }),
    {
      name: 'quanto-fico-state',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        events: s.events,
        participants: s.participants,
        activities: s.activities,
        payments: s.payments,
      }),
    },
  ),
);
