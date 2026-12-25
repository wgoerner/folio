import type { JournalMode, JournalMood } from '../shared/validation';

export interface HistoryTurnPayload {
  role: 'user' | 'assistant';
  content: string;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function postAuthed<TResponse>(
  endpoint: string,
  token: string,
  body: Record<string, unknown>,
): Promise<TResponse> {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const msg =
      payload && typeof payload === 'object' && 'error' in payload && typeof (payload as { error: unknown }).error === 'string'
        ? (payload as { error: string }).error
        : `Request failed with status ${response.status}.`;
    throw new ApiError(msg, response.status);
  }

  return payload as TResponse;
}

export function requestReflectionReply(
  token: string,
  params: {
    journalId?: string;
    mode: JournalMode;
    mood?: JournalMood;
    message: string;
    history: HistoryTurnPayload[];
  },
): Promise<{ reply: string; model: string }> {
  return postAuthed<{ reply: string; model: string }>('/api/journal/reflect', token, params);
}

export function requestJournalSummary(
  token: string,
  params: {
    journalId?: string;
    title?: string;
    history: HistoryTurnPayload[];
  },
): Promise<{ summary: string; model: string }> {
  return postAuthed<{ summary: string; model: string }>('/api/journal/summarize', token, params);
}

export function requestJournalTitle(
  token: string,
  message: string,
): Promise<{ title: string; model: string }> {
  return postAuthed<{ title: string; model: string }>('/api/journal/title', token, { message });
}
