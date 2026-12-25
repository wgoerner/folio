import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Plus,
  Search,
  LogOut,
  Send,
  FileText,
  Trash2,
  Menu,
  X,
  AlertCircle,
  RotateCcw,
  Check,
  Pencil,
  Loader2,
  ChevronDown,
  ChevronUp,
  BookOpen,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  listUserJournals,
  listJournalInteractions,
  persistConversationTurn,
  updateJournalMetadata,
  saveJournalSummary,
  deleteJournalWithInteractions,
  type JournalRecord,
  type InteractionRecord,
} from '../lib/firestoreService';
import {
  requestReflectionReply,
  requestJournalSummary,
  requestJournalTitle,
} from '../lib/apiClient';
import { formatFriendlyFirestoreError } from '../lib/firebase';
import {
  LIMITS,
  JOURNAL_MODES,
  JOURNAL_MOODS,
  truncateText,
  type JournalMode,
  type JournalMood,
} from '../shared/validation';
import { SafeMarkdown } from './SafeMarkdown';

const MODE_LABELS: Record<JournalMode, string> = {
  reflect: 'Reflect',
  brainstorm: 'Brainstorm',
  summarize: 'Summarize',
};

const MOOD_LABELS: Record<JournalMood, string> = {
  clear: 'Clear',
  thoughtful: 'Thoughtful',
  energized: 'Energized',
  unsettled: 'Unsettled',
  grateful: 'Grateful',
  curious: 'Curious',
};

const STARTER_PROMPTS: Array<{ mode: JournalMode; label: string; text: string }> = [
  {
    mode: 'reflect',
    label: 'Unpack today',
    text: 'Today felt busier than expected, and one conversation kept replaying in my mind. I want to understand what bothered me about it and what I actually need to say next.',
  },
  {
    mode: 'brainstorm',
    label: 'Explore a decision',
    text: 'I am weighing whether to commit the next three months to one focused project or leave room for smaller experiments. Help me think through the trade-offs.',
  },
  {
    mode: 'summarize',
    label: 'Weekly reset',
    text: 'Here are the highlights and loose ends from this week: I finished the core draft I had been avoiding, delayed two difficult replies, and noticed I focus best before noon.',
  },
];

interface PendingSave {
  journalId: string | null;
  isNewJournal: boolean;
  title: string;
  mode: JournalMode;
  mood?: JournalMood;
  userContent: string;
  assistantContent: string;
  model: string;
}

function formatShortDate(date: Date | null): string {
  if (!date) return 'Just now';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  }).format(date);
}

function formatTimeLabel(date: Date | null): string {
  if (!date) return 'Just now';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function deriveFallbackTitle(text: string): string {
  const firstSentence = text.trim().split(/[\n.!?]/)[0]?.trim() || 'Untitled Reflection';
  const words = firstSentence.split(/\s+/).slice(0, 6).join(' ');
  return truncateText(words, 60);
}

export function JournalDashboard() {
  const { user, signOutUser, getIdToken } = useAuth();
  const uid = user?.uid ?? '';

  const [journals, setJournals] = useState<JournalRecord[]>([]);
  const [journalsLoading, setJournalsLoading] = useState(true);
  const [journalsError, setJournalsError] = useState<string | null>(null);

  const [activeJournalId, setActiveJournalId] = useState<string | null>(null);
  const [interactions, setInteractions] = useState<InteractionRecord[]>([]);
  const [interactionsLoading, setInteractionsLoading] = useState(false);

  // Composer state
  const [draft, setDraft] = useState('');
  const [mode, setMode] = useState<JournalMode>('reflect');
  const [mood, setMood] = useState<JournalMood | ''>('');
  const [sending, setSending] = useState(false);
  const [savingStatus, setSavingStatus] = useState<'idle' | 'thinking' | 'saving'>('idle');
  const [pendingSave, setPendingSave] = useState<PendingSave | null>(null);
  const [composerError, setComposerError] = useState<string | null>(null);

  // Summary state
  const [summarizing, setSummarizing] = useState(false);
  const [summaryExpanded, setSummaryExpanded] = useState(true);
  const [pendingSummarySave, setPendingSummarySave] = useState<{ journalId: string; summary: string } | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  // Search & filter
  const [searchQuery, setSearchQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | JournalMode>('all');

  // Inline editing & delete confirmation
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleInput, setTitleInput] = useState('');
  const [titleSaving, setTitleSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Mobile drawer
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const activeJournal = useMemo(
    () => journals.find((j) => j.id === activeJournalId) ?? null,
    [journals, activeJournalId],
  );

  const filteredJournals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return journals.filter((j) => {
      if (modeFilter !== 'all' && j.mode !== modeFilter) return false;
      if (!q) return true;
      return (
        j.title.toLowerCase().includes(q) ||
        (j.lastMessagePreview?.toLowerCase().includes(q) ?? false) ||
        (j.summary?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [journals, searchQuery, modeFilter]);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const loadJournals = useCallback(async () => {
    if (!uid) return;
    setJournalsLoading(true);
    setJournalsError(null);
    try {
      const list = await listUserJournals(uid);
      setJournals(list);
    } catch (error) {
      setJournalsError(formatFriendlyFirestoreError(error));
    } finally {
      setJournalsLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    void loadJournals();
  }, [loadJournals]);

  const loadInteractions = useCallback(
    async (journalId: string) => {
      if (!uid) return;
      setInteractionsLoading(true);
      setComposerError(null);
      setSummaryError(null);
      try {
        const list = await listJournalInteractions(uid, journalId);
        setInteractions(list);
      } catch (error) {
        setComposerError(formatFriendlyFirestoreError(error));
        setInteractions([]);
      } finally {
        setInteractionsLoading(false);
      }
    },
    [uid],
  );

  const handleSelectJournal = useCallback(
    (journal: JournalRecord) => {
      setActiveJournalId(journal.id);
      setMode(journal.mode);
      setMood(journal.mood ?? '');
      setEditingTitle(false);
      setConfirmDeleteId(null);
      setPendingSave(null);
      setPendingSummarySave(null);
      setSummaryExpanded(Boolean(journal.summary));
      setSidebarOpen(false);
      void loadInteractions(journal.id);
    },
    [loadInteractions],
  );

  const handleNewEntry = useCallback(() => {
    setActiveJournalId(null);
    setInteractions([]);
    setMode('reflect');
    setMood('');
    setDraft('');
    setComposerError(null);
    setSummaryError(null);
    setPendingSave(null);
    setPendingSummarySave(null);
    setEditingTitle(false);
    setConfirmDeleteId(null);
    setSidebarOpen(false);
    window.setTimeout(() => textareaRef.current?.focus(), 60);
  }, []);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [interactions.length, savingStatus]);

  useEffect(() => {
    if (editingTitle) {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }
  }, [editingTitle]);

  const commitTurnToFirestore = useCallback(
    async (payload: PendingSave) => {
      setSavingStatus('saving');
      setComposerError(null);
      try {
        const result = await persistConversationTurn({
          userId: uid,
          journalId: payload.journalId,
          isNewJournal: payload.isNewJournal,
          title: payload.title,
          mode: payload.mode,
          mood: payload.mood,
          userContent: payload.userContent,
          assistantContent: payload.assistantContent,
          model: payload.model,
        });

        const now = new Date();
        const userMsg: InteractionRecord = {
          id: result.userInteractionId,
          ownerId: uid,
          journalId: result.journalId,
          role: 'user',
          content: payload.userContent,
          mode: payload.mode,
          createdAt: now,
        };
        const assistantMsg: InteractionRecord = {
          id: result.assistantInteractionId,
          ownerId: uid,
          journalId: result.journalId,
          role: 'assistant',
          content: payload.assistantContent,
          mode: payload.mode,
          model: payload.model,
          createdAt: now,
        };

        setInteractions((prev) => [...prev, userMsg, assistantMsg]);

        const preview = truncateText(payload.userContent.replace(/\s+/g, ' '), LIMITS.previewMax);
        setJournals((prev) => {
          if (payload.isNewJournal) {
            const newRecord: JournalRecord = {
              id: result.journalId,
              ownerId: uid,
              title: payload.title,
              mode: payload.mode,
              mood: payload.mood,
              lastMessagePreview: preview,
              messageCount: 2,
              createdAt: now,
              updatedAt: now,
            };
            return [newRecord, ...prev];
          }
          const updated = prev.map((j) =>
            j.id === result.journalId
              ? {
                  ...j,
                  mode: payload.mode,
                  lastMessagePreview: preview,
                  messageCount: j.messageCount + 2,
                  updatedAt: now,
                }
              : j,
          );
          return updated.sort(
            (a, b) => (b.updatedAt?.getTime() ?? 0) - (a.updatedAt?.getTime() ?? 0),
          );
        });

        setActiveJournalId(result.journalId);
        setPendingSave(null);
        setDraft('');
        setSavingStatus('idle');
        showNotice('Entry saved to your private archive.');
      } catch (error) {
        setPendingSave(payload);
        setSavingStatus('idle');
        setComposerError(
          `Reply generated, but saving failed: ${formatFriendlyFirestoreError(error)} Use "Retry Save" to store both turns.`,
        );
      }
    },
    [uid, showNotice],
  );

  const handleSubmit = async () => {
    const trimmed = draft.trim();
    if (!trimmed || sending || !uid) return;

    if (trimmed.length > LIMITS.contentMax) {
      setComposerError(`Entries are limited to ${LIMITS.contentMax.toLocaleString()} characters.`);
      return;
    }

    setSending(true);
    setSavingStatus('thinking');
    setComposerError(null);
    setPendingSave(null);

    try {
      const token = await getIdToken();
      if (!token) {
        throw new Error('Please sign in again to continue.');
      }

      const historyPayload = interactions
        .slice(-LIMITS.maxHistoryTurnsSent)
        .map((turn) => ({ role: turn.role, content: turn.content }));

      const isNewJournal = !activeJournalId;
      const titlePromise = isNewJournal
        ? requestJournalTitle(token, trimmed)
            .then((r) => r.title)
            .catch(() => deriveFallbackTitle(trimmed))
        : Promise.resolve(activeJournal?.title ?? 'Untitled Reflection');

      const [replyResult, resolvedTitle] = await Promise.all([
        requestReflectionReply(token, {
          journalId: activeJournalId ?? undefined,
          mode,
          mood: mood || undefined,
          message: trimmed,
          history: historyPayload,
        }),
        titlePromise,
      ]);

      await commitTurnToFirestore({
        journalId: activeJournalId,
        isNewJournal,
        title: resolvedTitle,
        mode,
        mood: mood || undefined,
        userContent: trimmed,
        assistantContent: replyResult.reply,
        model: replyResult.model,
      });
    } catch (error) {
      setSavingStatus('idle');
      setComposerError(
        error instanceof Error
          ? error.message
          : 'Could not generate a response right now. Your text is preserved.',
      );
    } finally {
      setSending(false);
    }
  };

  const handleRetryPendingSave = async () => {
    if (!pendingSave || sending) return;
    setSending(true);
    try {
      await commitTurnToFirestore(pendingSave);
    } finally {
      setSending(false);
    }
  };

  const persistSummaryToFirestore = useCallback(
    async (journalId: string, summaryText: string) => {
      try {
        await saveJournalSummary(uid, journalId, summaryText);
        const now = new Date();
        setJournals((prev) =>
          prev.map((j) => (j.id === journalId ? { ...j, summary: summaryText, updatedAt: now } : j)),
        );
        setPendingSummarySave(null);
        setSummaryExpanded(true);
        setSummaryError(null);
        showNotice('Summary saved.');
      } catch (error) {
        setPendingSummarySave({ journalId, summary: summaryText });
        setSummaryError(
          `Summary generated, but saving failed: ${formatFriendlyFirestoreError(error)}`,
        );
      }
    },
    [uid, showNotice],
  );

  const handleSummarize = async () => {
    if (!activeJournalId || interactions.length === 0 || summarizing) return;
    setSummarizing(true);
    setSummaryError(null);
    setPendingSummarySave(null);

    try {
      const token = await getIdToken();
      if (!token) throw new Error('Please sign in again to summarize this entry.');

      const result = await requestJournalSummary(token, {
        journalId: activeJournalId,
        title: activeJournal?.title,
        history: interactions
          .slice(-LIMITS.maxHistoryTurnsSent * 2)
          .map((t) => ({ role: t.role, content: t.content })),
      });

      await persistSummaryToFirestore(activeJournalId, result.summary);
    } catch (error) {
      setSummaryError(
        error instanceof Error ? error.message : 'Could not summarize this journal entry.',
      );
    } finally {
      setSummarizing(false);
    }
  };

  const handleStartEditTitle = () => {
    if (!activeJournal) return;
    setTitleInput(activeJournal.title);
    setEditingTitle(true);
  };

  const handleSaveTitle = async () => {
    if (!activeJournal || !uid) return;
    const cleaned = titleInput.trim();
    if (!cleaned) {
      setEditingTitle(false);
      return;
    }
    if (cleaned === activeJournal.title) {
      setEditingTitle(false);
      return;
    }
    setTitleSaving(true);
    try {
      await updateJournalMetadata(uid, activeJournal.id, {
        title: cleaned,
        mode: activeJournal.mode,
        mood: activeJournal.mood,
      });
      setJournals((prev) =>
        prev.map((j) =>
          j.id === activeJournal.id ? { ...j, title: cleaned, updatedAt: new Date() } : j,
        ),
      );
      setEditingTitle(false);
      showNotice('Title updated.');
    } catch (error) {
      setComposerError(formatFriendlyFirestoreError(error));
    } finally {
      setTitleSaving(false);
    }
  };

  const handleMoodChange = async (nextMood: JournalMood | '') => {
    setMood(nextMood);
    if (activeJournal && uid && nextMood) {
      try {
        await updateJournalMetadata(uid, activeJournal.id, {
          title: activeJournal.title,
          mode: activeJournal.mode,
          mood: nextMood,
        });
        setJournals((prev) =>
          prev.map((j) =>
            j.id === activeJournal.id ? { ...j, mood: nextMood, updatedAt: new Date() } : j,
          ),
        );
      } catch (error) {
        setComposerError(formatFriendlyFirestoreError(error));
      }
    }
  };

  const handleDeleteJournal = async (journalId: string) => {
    if (!uid || deleting) return;
    setDeleting(true);
    setComposerError(null);
    try {
      await deleteJournalWithInteractions(uid, journalId);
      setJournals((prev) => prev.filter((j) => j.id !== journalId));
      setConfirmDeleteId(null);
      if (activeJournalId === journalId) {
        setActiveJournalId(null);
        setInteractions([]);
        setMood('');
        setPendingSave(null);
        setPendingSummarySave(null);
      }
      showNotice('Entry deleted.');
    } catch (error) {
      setComposerError(formatFriendlyFirestoreError(error));
    } finally {
      setDeleting(false);
    }
  };

  const userInitial = (user?.displayName || user?.email || 'W').slice(0, 1).toUpperCase();
  const safeAvatar =
    user?.photoURL && user.photoURL.startsWith('https://') ? user.photoURL : null;

  return (
    <div className="h-screen w-full bg-[#F7F8FA] text-[#14171F] flex overflow-hidden">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#14171F]/30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Archive Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-[290px] shrink-0 bg-white border-r border-[#E2E5EB] flex flex-col transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Sidebar Header */}
        <div className="h-16 px-5 border-b border-[#E2E5EB] flex items-center justify-between shrink-0">
          <span className="font-serif text-xl font-semibold tracking-tight text-[#14171F]">
            Folio
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleNewEntry}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A5F]"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              New Entry
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-1.5 text-[#5A6272] hover:text-[#14171F] rounded-md"
              aria-label="Close archive menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search & Mode Filter */}
        <div className="p-4 border-b border-[#E2E5EB] space-y-3 shrink-0">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-[#5A6272] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search entries…"
              aria-label="Search past journal entries"
              className="w-full pl-8 pr-3 py-2 text-xs bg-[#F7F8FA] border border-[#E2E5EB] rounded-lg text-[#14171F] placeholder:text-[#7B8394] focus:outline-none focus:border-[#1E3A5F]"
            />
          </div>

          <div
            className="grid grid-cols-4 gap-1 p-1 bg-[#EEF0F4] rounded-lg"
            role="tablist"
            aria-label="Filter entries by mode"
          >
            {(['all', ...JOURNAL_MODES] as const).map((option) => (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={modeFilter === option}
                onClick={() => setModeFilter(option)}
                className={`py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                  modeFilter === option
                    ? 'bg-white text-[#14171F] shadow-sm'
                    : 'text-[#5A6272] hover:text-[#14171F]'
                }`}
              >
                {option === 'all' ? 'All' : option === 'brainstorm' ? 'Ideas' : MODE_LABELS[option]}
              </button>
            ))}
          </div>
        </div>

        {/* Archive List */}
        <div className="flex-1 overflow-y-auto folio-scroll px-3 py-3">
          {journalsLoading ? (
            <div className="space-y-2 p-1" aria-label="Loading past entries">
              {[1, 2, 3].map((n) => (
                <div key={n} className="p-3 rounded-lg bg-[#F7F8FA] animate-pulse">
                  <div className="h-3.5 w-3/4 bg-[#E2E5EB] rounded mb-2" />
                  <div className="h-2.5 w-1/2 bg-[#E2E5EB] rounded" />
                </div>
              ))}
            </div>
          ) : journalsError ? (
            <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
              <p className="mb-2">{journalsError}</p>
              <button
                type="button"
                onClick={() => void loadJournals()}
                className="font-medium underline underline-offset-2"
              >
                Retry loading
              </button>
            </div>
          ) : filteredJournals.length === 0 ? (
            <div className="px-3 py-10 text-center">
              <BookOpen className="w-6 h-6 text-[#9AA2B1] mx-auto mb-2.5" aria-hidden="true" />
              <p className="text-xs font-medium text-[#14171F] mb-1">
                {journals.length === 0 ? 'No entries yet' : 'No matching entries'}
              </p>
              <p className="text-xs text-[#5A6272] leading-relaxed">
                {journals.length === 0
                  ? 'Write your first reflection to start your private archive.'
                  : 'Try clearing your search or switching the mode filter.'}
              </p>
            </div>
          ) : (
            <ul className="space-y-1">
              {filteredJournals.map((entry) => {
                const isActive = entry.id === activeJournalId;
                return (
                  <li key={entry.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectJournal(entry)}
                      className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-[#1E3A5F] ${
                        isActive
                          ? 'bg-[#EEF0F4] text-[#14171F]'
                          : 'text-[#14171F] hover:bg-[#F7F8FA]'
                      }`}
                    >
                      <div className="text-sm font-medium truncate mb-0.5">{entry.title}</div>
                      <div className="flex items-center gap-1.5 text-[11px] text-[#5A6272] font-mono tabular-nums">
                        <span>{formatShortDate(entry.updatedAt ?? entry.createdAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{Math.max(1, Math.round(entry.messageCount / 2))} turns</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-sans">{MODE_LABELS[entry.mode]}</span>
                      </div>
                      {entry.lastMessagePreview && (
                        <p className="text-xs text-[#5A6272] truncate mt-1">
                          {entry.lastMessagePreview}
                        </p>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Account Footer */}
        <div className="p-4 border-t border-[#E2E5EB] flex items-center justify-between gap-3 shrink-0 bg-white">
          <div className="flex items-center gap-2.5 min-w-0">
            {safeAvatar ? (
              <img
                src={safeAvatar}
                alt={user?.displayName || 'User avatar'}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-[#E2E5EB] shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-[#1E3A5F] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                {userInitial}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#14171F] truncate">
                {user?.displayName || 'Private Writer'}
              </p>
              <p className="text-[11px] text-[#5A6272] truncate">{user?.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void signOutUser()}
            className="p-2 text-[#5A6272] hover:text-[#14171F] hover:bg-[#F7F8FA] rounded-lg transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#1E3A5F]"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Writing Canvas */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Top Workspace Header */}
        <header className="h-16 px-4 sm:px-6 bg-white border-b border-[#E2E5EB] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 text-[#5A6272] hover:text-[#14171F] hover:bg-[#F7F8FA] rounded-lg shrink-0"
              aria-label="Open archive menu"
            >
              <Menu className="w-4 h-4" />
            </button>

            {activeJournal && editingTitle ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSaveTitle();
                }}
                className="flex items-center gap-2 flex-1 max-w-md"
              >
                <input
                  ref={titleInputRef}
                  type="text"
                  value={titleInput}
                  maxLength={LIMITS.titleMax}
                  onChange={(e) => setTitleInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setEditingTitle(false);
                  }}
                  aria-label="Journal entry title"
                  className="flex-1 px-2.5 py-1 text-sm font-medium bg-[#F7F8FA] border border-[#1E3A5F] rounded-md text-[#14171F] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={titleSaving}
                  className="p-1.5 text-white bg-[#1E3A5F] rounded-md hover:bg-[#162C49]"
                  aria-label="Save title"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingTitle(false)}
                  className="p-1.5 text-[#5A6272] hover:text-[#14171F] rounded-md"
                  aria-label="Cancel rename"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </form>
            ) : (
              <div className="min-w-0 flex items-center gap-2">
                <h1 className="font-serif text-lg sm:text-xl font-semibold text-[#14171F] truncate">
                  {activeJournal ? activeJournal.title : 'New Reflection'}
                </h1>
                {activeJournal && (
                  <button
                    type="button"
                    onClick={handleStartEditTitle}
                    className="p-1 text-[#7B8394] hover:text-[#14171F] rounded shrink-0"
                    title="Rename entry"
                    aria-label="Rename entry"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {notice && (
              <span
                role="status"
                className="hidden sm:inline text-xs text-[#1E3A5F] mr-2 whitespace-nowrap"
              >
                {notice}
              </span>
            )}

            {activeJournal && (
              <>
                <button
                  type="button"
                  onClick={() => void handleSummarize()}
                  disabled={summarizing || interactions.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#14171F] bg-[#F7F8FA] border border-[#E2E5EB] rounded-lg hover:bg-[#EEF0F4] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1E3A5F]"
                >
                  {summarizing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{activeJournal.summary ? 'Refresh Summary' : 'Summarize'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setConfirmDeleteId((curr) =>
                      curr === activeJournal.id ? null : activeJournal.id,
                    )
                  }
                  className="p-2 text-[#5A6272] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#B91C1C]"
                  title="Delete entry"
                  aria-label="Delete entry"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </header>

        {/* Inline Delete Confirmation Bar */}
        {activeJournal && confirmDeleteId === activeJournal.id && (
          <div className="px-6 py-3 bg-[#FEF2F2] border-b border-[#FECACA] flex flex-wrap items-center justify-between gap-3 shrink-0">
            <p className="text-xs sm:text-sm text-[#991B1B]">
              Permanently delete <strong className="font-semibold">{activeJournal.title}</strong> and all saved turns?
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="px-3 py-1.5 text-xs font-medium text-[#14171F] bg-white border border-[#E2E5EB] rounded-md hover:bg-[#F7F8FA]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteJournal(activeJournal.id)}
                disabled={deleting}
                className="px-3 py-1.5 text-xs font-medium text-white bg-[#B91C1C] rounded-md hover:bg-[#991B1B] disabled:opacity-60"
              >
                {deleting ? 'Deleting…' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        )}

        {/* Conversation Timeline */}
        <div className="flex-1 overflow-y-auto folio-scroll">
          <div className="max-w-[760px] mx-auto px-5 sm:px-8 py-8 space-y-6">
            {/* Summary Error / Retry Banner */}
            {(summaryError || pendingSummarySave) && (
              <div
                role="alert"
                className="flex flex-wrap items-start justify-between gap-3 p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#991B1B]"
              >
                <div className="flex items-start gap-2.5 flex-1 min-w-[200px]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{summaryError}</span>
                </div>
                {pendingSummarySave && (
                  <button
                    type="button"
                    onClick={() =>
                      void persistSummaryToFirestore(
                        pendingSummarySave.journalId,
                        pendingSummarySave.summary,
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#991B1B] rounded-md hover:bg-[#7F1D1D] whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Retry Save
                  </button>
                )}
              </div>
            )}

            {/* Saved AI Summary Panel */}
            {activeJournal?.summary && (
              <section
                aria-label="Entry summary"
                className="bg-white border border-[#E2E5EB] rounded-xl overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setSummaryExpanded((prev) => !prev)}
                  className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-[#F7F8FA] transition-colors"
                >
                  <div className="flex items-center gap-2 text-xs font-medium text-[#1E3A5F]">
                    <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Saved Summary</span>
                  </div>
                  {summaryExpanded ? (
                    <ChevronUp className="w-4 h-4 text-[#5A6272]" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#5A6272]" aria-hidden="true" />
                  )}
                </button>
                {summaryExpanded && (
                  <div className="px-5 pb-5 pt-1 border-t border-[#E2E5EB]">
                    <SafeMarkdown content={activeJournal.summary} compact />
                  </div>
                )}
              </section>
            )}

            {/* Journal Empty State vs Turn Timeline */}
            {interactionsLoading ? (
              <div className="space-y-4 py-6" aria-label="Loading conversation turns">
                <div className="h-20 bg-white border border-[#E2E5EB] rounded-xl animate-pulse" />
                <div className="h-28 bg-white border border-[#E2E5EB] rounded-xl animate-pulse" />
              </div>
            ) : interactions.length === 0 ? (
              <div className="py-10 sm:py-16">
                <p className="text-xs text-[#5A6272] mb-3 font-mono tabular-nums">
                  {new Intl.DateTimeFormat('en-US', {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                  }).format(new Date())}
                </p>
                <h2 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-[#14171F] mb-4 max-w-xl">
                  What is on your mind right now?
                </h2>
                <p className="text-[15px] text-[#5A6272] leading-relaxed max-w-[54ch] mb-8">
                  Start with a raw thought, a lingering question, or a note from your day. Every turn is saved privately under your account so you can continue anytime.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {STARTER_PROMPTS.map((starter) => (
                    <button
                      key={starter.label}
                      type="button"
                      onClick={() => {
                        setMode(starter.mode);
                        setDraft(starter.text);
                        textareaRef.current?.focus();
                      }}
                      className="text-left p-4 bg-white border border-[#E2E5EB] rounded-xl hover:border-[#1E3A5F]/50 transition-colors focus-visible:outline-2 focus-visible:outline-[#1E3A5F]"
                    >
                      <div className="text-xs text-[#5A6272] mb-1.5">
                        {MODE_LABELS[starter.mode]}
                      </div>
                      <div className="font-serif text-base font-semibold text-[#14171F] mb-1.5">
                        {starter.label}
                      </div>
                      <p className="text-xs text-[#5A6272] line-clamp-3 leading-relaxed">
                        {starter.text}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {interactions.map((turn) =>
                  turn.role === 'user' ? (
                    <article key={turn.id} className="py-1">
                      <div className="flex items-center gap-2 text-xs text-[#5A6272] mb-2">
                        <span className="font-medium text-[#14171F]">You</span>
                        <span aria-hidden="true">·</span>
                        <span>{MODE_LABELS[turn.mode]}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatTimeLabel(turn.createdAt)}
                        </span>
                      </div>
                      <p className="text-[15px] leading-[1.7] text-[#14171F] whitespace-pre-wrap break-words">
                        {turn.content}
                      </p>
                    </article>
                  ) : (
                    <article
                      key={turn.id}
                      className="bg-white border border-[#E2E5EB] rounded-xl p-5 sm:p-6"
                    >
                      <div className="flex items-center gap-2 text-xs text-[#5A6272] mb-3">
                        <span className="font-serif font-semibold text-[#1E3A5F]">Folio</span>
                        <span aria-hidden="true">·</span>
                        <span>{MODE_LABELS[turn.mode]}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatTimeLabel(turn.createdAt)}
                        </span>
                      </div>
                      <SafeMarkdown content={turn.content} />
                    </article>
                  ),
                )}
              </div>
            )}

            {/* Pending state card while generating or saving */}
            {savingStatus === 'thinking' && (
              <div className="bg-white border border-[#E2E5EB] rounded-xl p-5 flex items-center gap-3 text-sm text-[#5A6272]">
                <Loader2 className="w-4 h-4 animate-spin text-[#1E3A5F] shrink-0" aria-hidden="true" />
                <span>Reading your entry and composing a response…</span>
              </div>
            )}

            {savingStatus === 'saving' && (
              <div className="bg-white border border-[#E2E5EB] rounded-xl p-5 flex items-center gap-3 text-sm text-[#5A6272]">
                <Loader2 className="w-4 h-4 animate-spin text-[#1E3A5F] shrink-0" aria-hidden="true" />
                <span>Saving both turns to your private Firestore archive…</span>
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>
        </div>

        {/* Sticky Composer */}
        <div className="bg-white border-t border-[#E2E5EB] px-4 sm:px-6 py-4 shrink-0">
          <div className="max-w-[760px] mx-auto space-y-3">
            {/* Persistent Error & Retry Save Banner */}
            {(composerError || pendingSave) && (
              <div
                role="alert"
                className="flex flex-wrap items-start justify-between gap-3 p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs sm:text-sm text-[#991B1B]"
              >
                <div className="flex items-start gap-2.5 flex-1 min-w-[200px]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{composerError}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {pendingSave ? (
                    <button
                      type="button"
                      onClick={() => void handleRetryPendingSave()}
                      disabled={sending}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#991B1B] rounded-md hover:bg-[#7F1D1D] disabled:opacity-60 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      Retry Save
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleSubmit()}
                      disabled={sending || !draft.trim()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#991B1B] rounded-md hover:bg-[#7F1D1D] disabled:opacity-60 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      Retry Send
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Mode & Mood Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                className="inline-flex items-center gap-1 p-1 bg-[#EEF0F4] rounded-lg"
                role="radiogroup"
                aria-label="Conversation mode"
              >
                {JOURNAL_MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={mode === m}
                    onClick={() => setMode(m)}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      mode === m
                        ? 'bg-white text-[#14171F] shadow-sm'
                        : 'text-[#5A6272] hover:text-[#14171F]'
                    }`}
                  >
                    {MODE_LABELS[m]}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <label className="sr-only" htmlFor="journal-mood-select">
                  Current mood
                </label>
                <select
                  id="journal-mood-select"
                  value={mood}
                  onChange={(e) => void handleMoodChange(e.target.value as JournalMood | '')}
                  className="px-2.5 py-1.5 text-xs bg-[#F7F8FA] border border-[#E2E5EB] rounded-lg text-[#14171F] focus:outline-none focus:border-[#1E3A5F]"
                >
                  <option value="">No mood note</option>
                  {JOURNAL_MOODS.map((option) => (
                    <option key={option} value={option}>
                      {MOOD_LABELS[option]}
                    </option>
                  ))}
                </select>
                <span className="text-[11px] text-[#5A6272] font-mono tabular-nums whitespace-nowrap">
                  {draft.length.toLocaleString()} / {LIMITS.contentMax.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Textarea + Submit */}
            <div className="flex items-end gap-3">
              <textarea
                ref={textareaRef}
                rows={2}
                value={draft}
                maxLength={LIMITS.contentMax}
                disabled={sending}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    void handleSubmit();
                  }
                }}
                placeholder={
                  mode === 'brainstorm'
                    ? 'Describe the idea, question, or decision you want to explore…'
                    : mode === 'summarize'
                      ? 'Paste notes or share the points you want distilled…'
                      : 'Write your journal entry or continue the conversation…'
                }
                aria-label="Journal entry composer"
                className="flex-1 resize-none max-h-48 min-h-[56px] px-4 py-3 text-[15px] leading-relaxed bg-[#F7F8FA] border border-[#E2E5EB] rounded-xl text-[#14171F] placeholder:text-[#7B8394] focus:outline-none focus:border-[#1E3A5F] focus:bg-white transition-colors"
              />
              <button
                type="button"
                onClick={() => void handleSubmit()}
                disabled={sending || !draft.trim() || Boolean(pendingSave)}
                className="inline-flex items-center justify-center gap-2 h-[56px] px-5 text-sm font-medium text-white bg-[#1E3A5F] rounded-xl hover:bg-[#162C49] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A5F]"
              >
                {sending ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="w-4 h-4" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">
                  {savingStatus === 'thinking'
                    ? 'Thinking…'
                    : savingStatus === 'saving'
                      ? 'Saving…'
                      : 'Send'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
