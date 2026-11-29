"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { CodebaseSource } from "@/lib/codebase-qa";
import { forgejoSourceFromRepoUrl } from "@/lib/forgejo-links";

type Index = { branch: string; commit_sha: string; file_count: number; limited: boolean; embedding_model: string | null };
type Job = { status: "pending" | "running" | "done" | "failed" | "cancelled"; error: string | null; waiting_for_worker: boolean };
type Conversation = { id: string; title: string };
type Message = { id: string; role: "user" | "assistant"; content: string; commit_sha: string | null; sources: CodebaseSource[] };
type IndexStatus = { index: Index | null; job: Job | null; current: boolean | null; indexError: string | null };
type State = IndexStatus & { conversations: Conversation[]; messages: Message[] };

function AnswerSources({ message, repoUrl }: { message: Message; repoUrl: string | null }) {
  if (message.sources.length === 0) return null;

  return (
    <details className="mt-4 border-t border-line pt-3 text-sm">
      <summary className="w-fit cursor-pointer font-medium text-accent">
        Sources ({message.sources.length}){message.commit_sha && ` · ${message.commit_sha.slice(0, 12)}`}
      </summary>
      <ol className="mt-3 space-y-3">
        {message.sources.map((source, i) => {
          const href = message.commit_sha && forgejoSourceFromRepoUrl(repoUrl, "commit", message.commit_sha, source.path, source.start_line, source.end_line);
          const label = `${source.path}:${source.start_line}–${source.end_line}`;
          return (
            <li key={`${source.path}:${source.start_line}`}>
              <p className="wrap-anywhere">[{i + 1}] {href ? <a href={href} className="text-accent underline underline-offset-2">{label}</a> : label}</p>
              <pre className="mt-2 max-h-60 overflow-auto rounded-md bg-background p-3 text-xs text-muted" tabIndex={0}>{source.content}</pre>
            </li>
          );
        })}
      </ol>
    </details>
  );
}

export default function CodebaseQuestions({ projectId, repoUrl, isOwner, usesAi, initialIndex }: {
  projectId: string;
  repoUrl: string | null;
  isOwner: boolean;
  usesAi: boolean;
  initialIndex: Index | null;
}) {
  const endpoint = `/api/projects/${projectId}/qa`;
  const [indexStatus, setIndexStatus] = useState<IndexStatus>({ index: initialIndex, job: null, current: null, indexError: null });
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversation, setConversation] = useState<string | null>(null);
  const [thread, setThread] = useState<{ id: string | null; messages: Message[] } | null>(null);
  const [loadError, setLoadError] = useState<{ id: string | null; message: string } | null>(null);
  const [reload, setReload] = useState(0);
  const [question, setQuestion] = useState("");
  const [pendingQuestion, setPendingQuestion] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [updatingIndex, setUpdatingIndex] = useState(false);
  const [error, setError] = useState("");
  const latestQuestion = useRef<HTMLElement | null>(null);
  const followQuestion = useRef(false);
  const history = useRef<HTMLElement | null>(null);

  const messages = thread?.id === conversation ? thread.messages : null;
  const threadError = loadError?.id === conversation ? loadError.message : null;
  const busy = Boolean(pendingQuestion) || deleting;
  const { index, job, current, indexError } = indexStatus;
  const indexing = job?.status === "pending" || job?.status === "running";
  const title = conversations.find((item) => item.id === conversation)?.title;

  const load = useCallback(async (id: string | null, signal?: AbortSignal): Promise<State> => {
    const response = await fetch(`${endpoint}${id ? `?conversation=${id}` : ""}`, { cache: "no-store", signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Could not load the conversation.");
    return data;
  }, [endpoint]);

  const showThread = useCallback((id: string | null, data: State) => {
    setIndexStatus(data);
    setConversations(data.conversations);
    setThread({ id, messages: data.messages });
    setLoadError(null);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(conversation, controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      showThread(conversation, data);
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      setLoadError({ id: conversation, message: error instanceof Error ? error.message : "Could not load the conversation." });
    });
    return () => controller.abort();
  }, [conversation, load, reload, showThread]);

  useEffect(() => {
    if (!indexing) return;
    const controller = new AbortController();
    const timer = setInterval(() => {
      load(null, controller.signal).then((data) => {
        if (!controller.signal.aborted) setIndexStatus(data);
      }).catch(() => {});
    }, 4000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [indexing, load]);

  useEffect(() => {
    if (followQuestion.current && history.current && latestQuestion.current) {
      history.current.scrollTop = latestQuestion.current.offsetTop - 16;
      if (messages && !pendingQuestion) followQuestion.current = false;
    }
  }, [messages, pendingQuestion]);

  function selectConversation(id: string | null) {
    if (id === conversation) return;
    followQuestion.current = false;
    if (history.current) history.current.scrollTop = 0;
    setError("");
    setLoadError(null);
    setThread(null);
    setConversation(id);
  }

  async function updateIndex(method: "POST" | "DELETE") {
    setError("");
    setUpdatingIndex(true);
    try {
      const response = await fetch(`${endpoint}/index`, { method });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not update the index.");
      setIndexStatus(await load(null));
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not update the index.");
    } finally {
      setUpdatingIndex(false);
    }
  }

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const draft = question.trim();
    if (busy || !messages || threadError || !usesAi || !draft) return;
    followQuestion.current = true;
    setPendingQuestion(draft);
    setError("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: draft, conversationId: conversation }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not get an answer.");
      setQuestion("");
      if (conversation !== data.conversationId) {
        setThread(null);
        setConversation(data.conversationId);
      } else {
        try {
          showThread(conversation, await load(conversation));
        } catch {
          setThread(null);
          setLoadError({ id: conversation, message: "Your question was saved. Could not load the updated conversation." });
        }
      }
    } catch (error) {
      followQuestion.current = false;
      setError(error instanceof Error ? error.message : "Could not get an answer.");
    } finally {
      setPendingQuestion("");
    }
  }

  async function removeConversation() {
    if (!conversation || busy) return;
    setError("");
    setDeleting(true);
    try {
      const response = await fetch(`${endpoint}?conversation=${conversation}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Could not delete the conversation.");
      setConversations((items) => items.filter((item) => item.id !== conversation));
      selectConversation(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not delete the conversation.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      <section aria-label="Repository index" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-panel px-4 py-3 text-sm">
        <div className="min-w-0 space-y-1 wrap-anywhere" aria-live="polite">
          <p>
            {index ? <><strong>{index.branch}</strong> at <code>{index.commit_sha.slice(0, 12)}</code> · {index.file_count} files indexed{current === false ? " · older snapshot" : ""}</> :
              "No repository snapshot available yet."}
          </p>
          {index && <p className="text-muted">{index.embedding_model ? "Semantic and keyword search" : "Keyword search"}</p>}
          {index?.limited && <p className="text-muted">The index is incomplete because repository limits were reached.</p>}
          {indexing && <p className="text-muted">{job.waiting_for_worker ? "Waiting for the Q&A worker." : "Preparing the repository index…"}</p>}
          {job?.status === "failed" && current === false && job.error && <p className="text-danger">{job.error}</p>}
          {indexError && <p className="text-danger">{indexError}</p>}
          {job?.status === "cancelled" && <p className="text-muted">Indexing cancelled. Refresh the index to try again.</p>}
        </div>
        {isOwner && (
          <button type="button" className="button" disabled={updatingIndex} onClick={() => updateIndex(indexing ? "DELETE" : "POST")}>
            {indexing ? "Cancel indexing" : "Refresh index"}
          </button>
        )}
      </section>

      <div className="grid items-start gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
        <aside aria-label="Conversations" className="min-w-0 rounded-xl border border-line bg-panel p-3">
          <button type="button" className="button w-full" disabled={busy} onClick={() => selectConversation(null)}>New conversation</button>
          {conversations.length > 0 && (
            <ul className="mt-2 max-h-44 space-y-1 overflow-y-auto md:max-h-[55dvh]">
              {conversations.map((item) => (
                <li key={item.id}>
                  <button type="button" disabled={busy} onClick={() => selectConversation(item.id)} aria-current={conversation === item.id ? "true" : undefined}
                    className={`min-h-11 w-full rounded-md px-3 py-2 text-left text-sm wrap-anywhere hover:bg-background disabled:opacity-55 ${conversation === item.id ? "bg-accent/10 font-semibold text-accent" : "text-muted"}`}>
                    {item.title}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <div className="min-w-0 rounded-xl border border-line bg-panel">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
            <h2 className="min-w-0 font-semibold wrap-anywhere">{title ?? (conversation ? "Conversation" : "New conversation")}</h2>
            {conversation && (
              <button type="button" onClick={removeConversation} disabled={busy} className="min-h-9 text-sm text-muted underline underline-offset-4 hover:text-danger disabled:opacity-55">
                Delete conversation
              </button>
            )}
          </header>

          <section ref={history} aria-label="Messages" tabIndex={0}
            className="relative max-h-[min(45dvh,24rem)] min-h-48 space-y-4 overflow-auto overscroll-contain p-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent sm:p-5 md:max-h-[clamp(12rem,calc(100dvh-40rem),36rem)]">
            {threadError ? (
              <div className="space-y-2">
                <p role="alert" className="text-sm text-danger">{threadError}</p>
                <button type="button" className="button" onClick={() => { setLoadError(null); setReload((count) => count + 1); }}>Try again</button>
              </div>
            ) : !messages ? (
              <p role="status" className="text-sm text-muted">Loading conversation…</p>
            ) : !messages.length && !pendingQuestion && (
              <p className="text-sm text-muted">Ask about the repository, its setup, or how a feature works. Answers can cite files and line numbers.</p>
            )}
            {messages?.map((message, i) => {
              const fromUser = message.role === "user";
              return (
                <article key={message.id} ref={fromUser && i === messages.length - 2 && !pendingQuestion ? latestQuestion : undefined}
                  className={`min-w-0 rounded-xl border p-3 sm:p-4 ${fromUser ? "ml-auto w-fit max-w-[90%] border-accent/25 bg-accent/10" : "border-line bg-background"}`}>
                  <p className="mb-2 text-xs font-semibold text-accent">{fromUser ? "You" : "Assistant"}</p>
                  {fromUser ? <p className="whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed">{message.content}</p> : (
                    <div className="qa-markdown">
                      <Markdown remarkPlugins={[remarkGfm]} remarkRehypeOptions={{ clobberPrefix: `qa-${message.id}-` }}
                        skipHtml disallowedElements={["img"]} components={{
                        pre: ({ children }) => <pre tabIndex={0}>{children}</pre>,
                        table: ({ children }) => <div className="overflow-x-auto" role="region" aria-label="Answer table" tabIndex={0}><table>{children}</table></div>,
                      }}>{message.content}</Markdown>
                    </div>
                  )}
                  <AnswerSources message={message} repoUrl={repoUrl} />
                </article>
              );
            })}
            {pendingQuestion && (
              <>
                <article ref={latestQuestion} className="ml-auto w-fit max-w-[90%] rounded-xl border border-accent/25 bg-accent/10 p-3 sm:p-4">
                  <p className="mb-2 text-xs font-semibold text-accent">You</p>
                  <p className="whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed">{pendingQuestion}</p>
                </article>
                <p role="status" className="text-sm text-muted">The assistant is thinking…</p>
              </>
            )}
          </section>

          <form onSubmit={ask} className="space-y-2 border-t border-line p-4">
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            <label htmlFor="codebase-question" className="block text-sm font-semibold">Message the assistant</label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <textarea id="codebase-question" className="field min-w-0 resize-y bg-background" placeholder="Ask about this repository…" value={question}
                onChange={(event) => setQuestion(event.target.value)} rows={2} maxLength={1000} required readOnly={busy || !usesAi} aria-describedby="codebase-question-note" />
              <button type="submit" disabled={busy || !messages || Boolean(threadError) || !question.trim() || !usesAi} className="button button-primary shrink-0 self-end">
                {pendingQuestion ? "Thinking…" : "Send message"}
              </button>
            </div>
            <p id="codebase-question-note" className="text-xs text-muted">{usesAi ? "Messages, retrieved code, and code used for semantic indexing are sent to OpenRouter." : "Configure OpenRouter to enable AI answers."}</p>
          </form>
        </div>
      </div>
    </div>
  );
}
