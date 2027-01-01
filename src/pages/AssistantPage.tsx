import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Trash2,
  MessageSquareText,
  ArrowRight,
  Info,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RotateCcw,
  BarChart3,
  ClipboardList,
  CalendarRange,
  Settings,
} from 'lucide-react';
import {
  AssistantConversationTurn,
  AssistantMessage,
  AssistantStatusResponse,
  NavigationSection,
} from '@/src/types';
import { AcademicStore } from '@/src/hooks/useAcademicStore';
import { PageHeader } from '@/src/components/ui/PageHeader';
import { Button } from '@/src/components/ui/Button';
import { generateId } from '@/src/utils/formatters';
import {
  AssistantApiError,
  buildAssistantWorkspaceContext,
  fetchAssistantStatus,
  sendAssistantChat,
} from '@/src/services/ai/assistantApiClient';
import {
  clearAssistantMessagesDocs,
  loadAssistantMessages,
  saveAssistantMessageDoc,
} from '@/src/services/storage/firestoreRepository';

const SUGGESTED_PROMPTS: Array<{
  prompt: string;
  description: string;
  targetSection: NavigationSection;
  targetLabel: string;
}> = [
  {
    prompt: 'Analyse my teacher workload.',
    description: 'Review assigned vs. maximum weekly periods across faculty.',
    targetSection: 'reports',
    targetLabel: 'Open Workload Analytics',
  },
  {
    prompt: 'Check my teaching assignments.',
    description: 'Inspect class-section-subject-teacher pairings and gaps.',
    targetSection: 'assignments',
    targetLabel: 'Open Teaching Assignments',
  },
  {
    prompt: 'Identify missing timetable requirements.',
    description: 'Check classes, sections, eligibility, and weekly caps.',
    targetSection: 'timetable',
    targetLabel: 'Open Timetable Generator',
  },
  {
    prompt: 'Suggest improvements to subject distribution.',
    description: 'Compare department period balance across your curriculum.',
    targetSection: 'reports',
    targetLabel: 'View Subject Distribution',
  },
  {
    prompt: 'Help me understand scheduling conflicts.',
    description: 'See detected workload, slot, and eligibility issues.',
    targetSection: 'reports',
    targetLabel: 'View Conflict Report',
  },
  {
    prompt: 'Explain timetable generation settings.',
    description: 'Review working days, daily periods, and break timings.',
    targetSection: 'settings',
    targetLabel: 'Open Settings',
  },
];

interface AssistantPageProps {
  store: AcademicStore;
  onNavigate: (section: NavigationSection) => void;
}

function inferNavigationTarget(
  text: string,
  relatedSection?: NavigationSection,
  relatedLabel?: string
): { targetSection: NavigationSection; targetLabel: string } {
  const lower = text.toLowerCase();
  const targetSection: NavigationSection =
    relatedSection ??
    (lower.includes('workload') ||
    lower.includes('conflict') ||
    lower.includes('report') ||
    lower.includes('distribution')
      ? 'reports'
      : lower.includes('setting') || lower.includes('break') || lower.includes('bell')
        ? 'settings'
        : lower.includes('assign')
          ? 'assignments'
          : lower.includes('teacher')
            ? 'teachers'
            : lower.includes('subject')
              ? 'subjects'
              : lower.includes('class') || lower.includes('section')
                ? 'classes'
                : 'timetable');

  const labelMap: Record<NavigationSection, string> = {
    dashboard: 'Open Dashboard',
    teachers: 'Open Teacher Management',
    classes: 'Open Classes & Sections',
    subjects: 'Open Subject Management',
    assignments: 'Open Teaching Assignments',
    assistant: 'Stay in AI Assistant',
    timetable: 'Open Timetable Generator',
    reports: 'Open Reports & Analytics',
    settings: 'Open Settings',
  };

  return {
    targetSection,
    targetLabel: relatedLabel ?? labelMap[targetSection],
  };
}

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedAssistantContent({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`${keyPrefix}-list`} className="list-disc pl-5 space-y-1 text-slate-700">
        {listItems.map((item, idx) => (
          <li key={idx} className="leading-relaxed">
            {renderInlineBold(item)}
          </li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`empty-${index}`);
      return;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      listItems.push(bulletMatch[1]);
      return;
    }

    const headingMatch = line.match(/^#{1,4}\s+(.*)$/);
    if (headingMatch) {
      flushList(`h-${index}`);
      blocks.push(
        <h4 key={`h-${index}`} className="text-sm font-semibold text-slate-900 pt-1">
          {renderInlineBold(headingMatch[1])}
        </h4>
      );
      return;
    }

    flushList(`p-${index}`);
    blocks.push(
      <p key={`p-${index}`} className="leading-relaxed text-slate-700">
        {renderInlineBold(line)}
      </p>
    );
  });

  flushList('end');

  return <div className="space-y-2 text-xs sm:text-sm">{blocks}</div>;
}

export function AssistantPage({ store, onNavigate }: AssistantPageProps) {
  const { metrics, ownerUid, workspaceId, notify } = store;

  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [status, setStatus] = useState<AssistantStatusResponse | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [lastFailedRequest, setLastFailedRequest] = useState<{
    prompt: string;
    relatedSection?: NavigationSection;
    relatedLabel?: string;
  } | null>(null);

  const endRef = useRef<HTMLDivElement>(null);
  const requestAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingHistory(true);
    loadAssistantMessages(ownerUid, workspaceId)
      .then((loaded) => {
        if (!active) return;
        const cleaned = loaded.filter(
          (m) =>
            m.role !== 'system-notice' &&
            !(m.role === 'assistant' && m.content.trim().toLowerCase() === 'response')
        );
        setMessages(cleaned);
      })
      .catch(() => {
        if (active) setMessages([]);
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, [ownerUid, workspaceId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  useEffect(() => {
    const controller = new AbortController();
    fetchAssistantStatus(controller.signal)
      .then((res) => {
        setStatus(res);
        setStatusError(null);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setStatus(null);
        setStatusError(
          err instanceof Error
            ? err.message
            : 'Unable to check Gemini API backend status.'
        );
      });

    return () => {
      controller.abort();
      requestAbortRef.current?.abort();
    };
  }, []);

  const executeChat = async (
    trimmed: string,
    historyForRequest: AssistantConversationTurn[],
    targetSection: NavigationSection,
    targetLabel: string
  ) => {
    requestAbortRef.current?.abort();
    const controller = new AbortController();
    requestAbortRef.current = controller;

    setIsSending(true);
    setLastFailedRequest(null);

    try {
      const workspaceContext = buildAssistantWorkspaceContext(store);
      const result = await sendAssistantChat(
        {
          messages: historyForRequest,
          workspaceContext,
        },
        controller.signal
      );

      const replyMsg: AssistantMessage = {
        id: generateId('msg-a'),
        role: 'assistant',
        content: result.reply,
        model: result.model,
        timestamp: new Date().toISOString(),
        relatedSection: targetSection,
        relatedLabel: targetLabel,
      };

      setMessages((prev) => [...prev, replyMsg]);
      void saveAssistantMessageDoc(ownerUid, workspaceId, replyMsg).catch(() => {});
      setStatus({ configured: true, model: result.model });
      setStatusError(null);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }

      const errorText =
        error instanceof Error
          ? error.message
          : 'Failed to receive a response from the Gemini API.';
      const errorCategory =
        error instanceof AssistantApiError && error.category
          ? error.category
          : 'Gemini service unavailable';
      const errorStatusLabel =
        error instanceof AssistantApiError && error.httpStatus
          ? `HTTP ${error.httpStatus}`
          : '';
      const headerLabel = errorStatusLabel
        ? `${errorCategory} (${errorStatusLabel})`
        : errorCategory;

      const errorMsg: AssistantMessage = {
        id: generateId('msg-e'),
        role: 'error',
        content: `${headerLabel}\n${errorText}`,
        model: error instanceof AssistantApiError ? error.model : undefined,
        timestamp: new Date().toISOString(),
        relatedSection: targetSection,
        relatedLabel: targetLabel,
      };

      setMessages((prev) => [...prev, errorMsg]);
      void saveAssistantMessageDoc(ownerUid, workspaceId, errorMsg).catch(() => {});
      setLastFailedRequest({
        prompt: trimmed,
        relatedSection: targetSection,
        relatedLabel: targetLabel,
      });
    } finally {
      if (requestAbortRef.current === controller) {
        requestAbortRef.current = null;
      }
      setIsSending(false);
    }
  };

  const sendPrompt = (
    text: string,
    relatedSection?: NavigationSection,
    relatedLabel?: string
  ) => {
    const trimmed = text.trim();
    if (!trimmed || isSending) return;

    const { targetSection, targetLabel } = inferNavigationTarget(
      trimmed,
      relatedSection,
      relatedLabel
    );

    const priorTurns: AssistantConversationTurn[] = messages
      .filter(
        (m): m is AssistantMessage & { role: 'user' | 'assistant' } =>
          m.role === 'user' || m.role === 'assistant'
      )
      .map((m) => ({ role: m.role, content: m.content }));

    const userMsg: AssistantMessage = {
      id: generateId('msg-u'),
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    void saveAssistantMessageDoc(ownerUid, workspaceId, userMsg).catch(() => {});
    setDraft('');

    void executeChat(
      trimmed,
      [...priorTurns, { role: 'user', content: trimmed }],
      targetSection,
      targetLabel
    );
  };

  const handleRetry = () => {
    if (!lastFailedRequest || isSending) return;

    const { prompt, relatedSection, relatedLabel } = lastFailedRequest;
    const { targetSection, targetLabel } = inferNavigationTarget(
      prompt,
      relatedSection,
      relatedLabel
    );

    const cleanedHistory = messages
      .filter(
        (m): m is AssistantMessage & { role: 'user' | 'assistant' } =>
          m.role === 'user' || m.role === 'assistant'
      )
      .map((m) => ({ role: m.role, content: m.content }));

    // Ensure the failed prompt is the latest user turn without duplicating it
    const lastTurn = cleanedHistory[cleanedHistory.length - 1];
    const requestTurns =
      lastTurn && lastTurn.role === 'user' && lastTurn.content === prompt
        ? cleanedHistory
        : [...cleanedHistory, { role: 'user' as const, content: prompt }];

    void executeChat(prompt, requestTurns, targetSection, targetLabel);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    sendPrompt(draft);
  };

  const clearConversation = () => {
    requestAbortRef.current?.abort();
    setIsSending(false);
    setLastFailedRequest(null);
    setMessages([]);
    void clearAssistantMessagesDocs(ownerUid, workspaceId).catch(() => {
      notify('error', 'Could not clear saved chat history');
    });
  };

  const formatTime = (iso: string) =>
    new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Assistant"
        description="Conversational workspace connected to Google Gemini via a secure Node.js server route to analyse your live school data."
        actions={
          messages.length > 0 ? (
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              onClick={clearConversation}
            >
              Clear Conversation
            </Button>
          ) : undefined
        }
      />

      {/* Live Backend Status Banner */}
      {status?.configured ? (
        <div className="flex items-start gap-3 rounded-2xl bg-gradient-to-r from-teal-50/90 via-emerald-50/70 to-blue-50/90 border border-teal-200/80 px-5 py-4 text-sm text-teal-950">
          <CheckCircle2 className="h-4 w-4 text-teal-600 mt-0.5 shrink-0" />
          <div className="space-y-0.5">
            <p className="font-semibold">
              Connected to Google Gemini ({status.model})
            </p>
            <p className="text-xs text-teal-900/80 leading-relaxed">
              Responses are generated server-side through{' '}
              <span className="font-mono">/api/assistant/chat</span> using your live
              teachers, subjects, classes, assignments, conflicts, and schedule settings.
            </p>
          </div>
        </div>
      ) : status && !status.configured ? (
        <div className="flex items-start gap-3 rounded-2xl bg-gradient-to-r from-amber-50/90 via-orange-50/60 to-yellow-50/90 border border-amber-200/80 px-5 py-4 text-sm text-amber-950">
          <AlertCircle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
          <div className="space-y-0.5">
            <p className="font-semibold">Gemini API key not configured on server</p>
            <p className="text-xs text-amber-900/80 leading-relaxed">
              No fake AI replies are displayed here. Configure{' '}
              <span className="font-mono">GEMINI_API_KEY</span> in the{' '}
              <span className="font-semibold">Settings &gt; Secrets</span> panel to enable
              live analysis.
            </p>
          </div>
        </div>
      ) : statusError ? (
        <div className="flex items-start gap-3 rounded-2xl bg-rose-50/90 border border-rose-200/80 px-5 py-4 text-sm text-rose-950">
          <AlertCircle className="h-4 w-4 text-rose-600 mt-0.5 shrink-0" />
          <div className="space-y-0.5">
            <p className="font-semibold">Assistant backend unavailable</p>
            <p className="text-xs text-rose-900/80 leading-relaxed">{statusError}</p>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-2xl bg-gradient-to-r from-indigo-50/90 via-purple-50/70 to-blue-50/90 border border-indigo-200/80 px-5 py-4 text-sm text-indigo-950">
          <Info className="h-4 w-4 text-indigo-600 mt-0.5 shrink-0" />
          <div className="space-y-0.5">
            <p className="font-semibold">Checking Gemini server connection…</p>
            <p className="text-xs text-indigo-900/80 leading-relaxed">
              Verifying backend readiness at{' '}
              <span className="font-mono">/api/assistant/status</span>.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Main Chat Surface */}
        <section className="xl:col-span-8 bg-white border border-slate-200/80 rounded-2xl overflow-hidden flex flex-col min-h-[520px] max-h-[680px]">
          {/* Chat Header */}
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white">
                <MessageSquareText className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Scheduling Assistant Workspace
                </p>
                <p className="text-[11px] text-slate-500">
                  Backend endpoint:{' '}
                  <span className="font-mono">/api/assistant/chat</span>
                  {status?.configured ? ` · ${status.model}` : ''}
                </p>
              </div>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              {messages.filter((m) => m.role === 'user').length} prompt(s)
            </span>
          </div>

          {/* Messages Feed */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {loadingHistory ? (
              <div className="h-full flex items-center justify-center gap-2 text-sm text-slate-500 py-8">
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                <span>Loading your private conversation history…</span>
              </div>
            ) : messages.length === 0 && !isSending ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-8 px-4">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-50 text-purple-600 border border-purple-100 mb-3">
                  <MessageSquareText className="h-5 w-5" />
                </span>
                <h2 className="text-base font-semibold text-slate-900">
                  Start a scheduling conversation
                </h2>
                <p className="mt-1.5 max-w-md text-sm text-slate-500 leading-relaxed">
                  Ask a question below or pick a suggested prompt to analyse your school
                  timetable data with Google Gemini. Your current workspace has{' '}
                  <span className="font-mono font-medium text-slate-700 tabular-nums">
                    {metrics.totalTeachers}
                  </span>{' '}
                  teachers,{' '}
                  <span className="font-mono font-medium text-slate-700 tabular-nums">
                    {metrics.totalAssignments}
                  </span>{' '}
                  assignments, and{' '}
                  <span className="font-mono font-medium text-slate-700 tabular-nums">
                    {metrics.errorConflictCount}
                  </span>{' '}
                  detected error(s).
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[82%] rounded-2xl rounded-br-md brand-gradient text-white px-4 py-3 text-sm leading-relaxed shadow-xs">
                        <p className="whitespace-pre-wrap">{msg.content}</p>
                        <p className="mt-1 text-[10px] text-blue-100/80 text-right tabular-nums">
                          {formatTime(msg.timestamp)}
                        </p>
                      </div>
                    </div>
                  );
                }

                if (msg.role === 'assistant') {
                  return (
                    <div key={msg.id} className="flex justify-start">
                      <div className="max-w-[88%] rounded-2xl rounded-bl-md bg-slate-50 border border-slate-200 px-4 py-3.5 text-sm text-slate-800 space-y-2.5">
                        <div className="flex items-center justify-between gap-4">
                          <p className="text-[11px] font-semibold text-indigo-700">
                            Gemini Assistant
                            {msg.model ? (
                              <span className="font-normal text-slate-400">
                                {' '}
                                · {msg.model}
                              </span>
                            ) : null}
                          </p>
                          <span className="text-[10px] text-slate-400 tabular-nums">
                            {formatTime(msg.timestamp)}
                          </span>
                        </div>
                        <FormattedAssistantContent content={msg.content} />
                        {msg.relatedSection && msg.relatedLabel && (
                          <button
                            type="button"
                            onClick={() => onNavigate(msg.relatedSection!)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:text-indigo-900 cursor-pointer pt-0.5"
                          >
                            {msg.relatedLabel}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                }

                if (msg.role === 'error') {
                  const isRetryableLatest =
                    lastFailedRequest !== null &&
                    msg.id === messages[messages.length - 1]?.id;
                  const lines = msg.content.split('\n');
                  const hasCategoryHeader = lines.length > 1;
                  const titleText = hasCategoryHeader ? lines[0] : 'Gemini API Error';
                  const bodyText = hasCategoryHeader ? lines.slice(1).join('\n') : msg.content;

                  return (
                    <div key={msg.id} className="flex justify-start">
                      <div className="max-w-[88%] rounded-2xl rounded-bl-md bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-900 leading-relaxed space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>{titleText}</span>
                          {msg.model && (
                            <span className="font-normal text-rose-600/80">
                              · {msg.model}
                            </span>
                          )}
                        </div>
                        <p className="text-xs sm:text-sm text-rose-900">{bodyText}</p>
                        <div className="flex flex-wrap items-center gap-4 pt-0.5">
                          {isRetryableLatest && (
                            <button
                              type="button"
                              onClick={handleRetry}
                              disabled={isSending}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-800 hover:text-rose-950 cursor-pointer disabled:opacity-50"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Retry
                            </button>
                          )}
                          {msg.relatedSection && msg.relatedLabel && (
                            <button
                              type="button"
                              onClick={() => onNavigate(msg.relatedSection!)}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:text-indigo-900 cursor-pointer"
                            >
                              {msg.relatedLabel}
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                }

                return null;
              })
            )}

            {isSending && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2.5 rounded-2xl rounded-bl-md bg-slate-50 border border-slate-200 px-4 py-3 text-xs sm:text-sm text-slate-600">
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-600 shrink-0" />
                  <span>Analysing your school data with Gemini…</span>
                </div>
              </div>
            )}

            <div ref={endRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={handleSubmit}
            className="p-4 border-t border-slate-100 bg-slate-50/50 flex items-center gap-2.5 shrink-0"
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              disabled={isSending}
              placeholder="Ask about teacher workload, conflicts, or timetable settings..."
              aria-label="Message input"
              className="flex-1 h-11 px-4 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-purple-500 transition-colors disabled:opacity-60"
            />
            <Button
              type="submit"
              variant="gradient"
              disabled={!draft.trim() || isSending}
              rightIcon={
                isSending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )
              }
            >
              {isSending ? 'Sending' : 'Send'}
            </Button>
          </form>
        </section>

        {/* Suggested Prompts & Quick Links */}
        <aside className="xl:col-span-4 space-y-5">
          <section className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h2 className="text-sm font-semibold text-slate-900">Suggested Prompts</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Click any prompt to ask Gemini about your live school data
              </p>
            </div>
            <ul className="divide-y divide-slate-100">
              {SUGGESTED_PROMPTS.map((item) => (
                <li key={item.prompt}>
                  <button
                    type="button"
                    disabled={isSending}
                    onClick={() =>
                      sendPrompt(item.prompt, item.targetSection, item.targetLabel)
                    }
                    className="w-full px-5 py-3.5 text-left hover:bg-purple-50/50 transition-colors cursor-pointer group disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium text-slate-900 group-hover:text-purple-800">
                        {item.prompt}
                      </p>
                      <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-purple-600 mt-0.5 shrink-0" />
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">{item.description}</p>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Live Data Views (Available Now)
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'Analytics', section: 'reports' as NavigationSection, icon: BarChart3 },
                { label: 'Assignments', section: 'assignments' as NavigationSection, icon: ClipboardList },
                { label: 'Generator', section: 'timetable' as NavigationSection, icon: CalendarRange },
                { label: 'Settings', section: 'settings' as NavigationSection, icon: Settings },
              ].map((link) => {
                const Icon = link.icon;
                return (
                  <button
                    key={link.section}
                    type="button"
                    onClick={() => onNavigate(link.section)}
                    className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:border-indigo-200 hover:bg-indigo-50/40 cursor-pointer transition-colors"
                  >
                    <Icon className="h-3.5 w-3.5 text-indigo-600" />
                    <span>{link.label}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
