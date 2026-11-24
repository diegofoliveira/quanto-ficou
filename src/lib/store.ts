import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { createId } from './format';
import { removeReceipts } from './files';
import type { Activity, AppEvent, EventKind, Participant } from './types';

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

interface QuantoFicoState {
  events: AppEvent[];
  participants: Participant[];
  activities: Activity[];

  addEvent(input: NewEventInput): AppEvent;
  deleteEvent(id: string): void;
  finalizeEvent(id: string): void;
  reopenEvent(id: string): void;

  addParticipant(eventId: string, name: string): Participant;
  removeParticipant(id: string): void;

  addActivity(input: NewActivityInput): Activity;
  updateActivity(
    id: string,
    patch: Partial<Pick<Activity, 'title' | 'amountCents' | 'paidByParticipantId' | 'splitWithParticipantIds' | 'receiptUris' | 'date'>>,
  ): void;
  deleteActivity(id: string): void;

  resetAll(): void;
}

export const useQuantoFico = create<QuantoFicoState>()(
  persist(
    (set) => ({
      events: [],
      participants: [],
      activities: [],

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
          const receipts = s.activities
            .filter((a) => a.eventId === id)
            .flatMap((a) => a.receiptUris);
          if (receipts.length > 0) void removeReceipts(receipts);
          return {
            events: s.events.filter((e) => e.id !== id),
            participants: s.participants.filter((p) => p.eventId !== id),
            activities: s.activities.filter((a) => a.eventId !== id),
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

      resetAll: () => {
        set((s) => {
          const receipts = s.activities.flatMap((a) => a.receiptUris);
          if (receipts.length > 0) void removeReceipts(receipts);
          return { events: [], participants: [], activities: [] };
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
      }),
    },
  ),
);
