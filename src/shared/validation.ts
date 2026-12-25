import { z } from 'zod';

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const LIMITS = {
  idMin: 1,
  idMax: 128,
  displayNameMin: 1,
  displayNameMax: 120,
  emailMin: 3,
  emailMax: 254,
  photoURLMax: 1000,
  titleMin: 1,
  titleMax: 160,
  summaryMax: 4000,
  previewMax: 240,
  contentMin: 1,
  contentMax: 12000,
  modelMax: 80,
  maxMessagesPerJournal: 500,
  maxHistoryTurnsSent: 30,
} as const;

export const JOURNAL_MODES = ['reflect', 'brainstorm', 'summarize'] as const;
export type JournalMode = (typeof JOURNAL_MODES)[number];

export const JOURNAL_MOODS = [
  'clear',
  'thoughtful',
  'energized',
  'unsettled',
  'grateful',
  'curious',
] as const;
export type JournalMood = (typeof JOURNAL_MOODS)[number];

export const INTERACTION_ROLES = ['user', 'assistant'] as const;
export type InteractionRole = (typeof INTERACTION_ROLES)[number];

export const journalModeSchema = z.enum(JOURNAL_MODES);
export const journalMoodSchema = z.enum(JOURNAL_MOODS);
export const idSchema = z.string().min(LIMITS.idMin).max(LIMITS.idMax).regex(ID_PATTERN);

export const chatTurnSchema = z.object({
  role: z.enum(INTERACTION_ROLES),
  content: z.string().trim().min(LIMITS.contentMin).max(LIMITS.contentMax),
});

export const reflectRequestSchema = z.object({
  journalId: idSchema.optional(),
  mode: journalModeSchema.default('reflect'),
  mood: journalMoodSchema.optional(),
  message: z.string().trim().min(LIMITS.contentMin).max(LIMITS.contentMax),
  history: z.array(chatTurnSchema).max(LIMITS.maxHistoryTurnsSent).default([]),
});

export const summarizeRequestSchema = z.object({
  journalId: idSchema.optional(),
  title: z.string().trim().min(LIMITS.titleMin).max(LIMITS.titleMax).optional(),
  history: z.array(chatTurnSchema).min(1).max(LIMITS.maxHistoryTurnsSent * 2),
});

export const titleRequestSchema = z.object({
  message: z.string().trim().min(LIMITS.contentMin).max(LIMITS.contentMax),
});

/**
 * Strips all undefined properties recursively so Firestore SDK writes never reject
 * due to unsupported undefined field values.
 */
export function stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      cleaned[key] = value;
    }
  }
  return cleaned as Partial<T>;
}

export function truncateText(input: string, maxLength: number): string {
  const trimmed = input.trim();
  if (trimmed.length <= maxLength) {
    return trimmed;
  }
  return `${trimmed.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}
