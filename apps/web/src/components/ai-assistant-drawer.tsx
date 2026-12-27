'use client';

import React, { useRef, useState } from 'react';
import {
  Bot,
  Send,
  Square,
  ThumbsDown,
  ThumbsUp,
  X,
  AlertTriangle,
  Database,
  Sparkles,
} from 'lucide-react';
import { UserRole } from '@routesphere/shared';
import {
  AiMessage,
  isAiEnabledInEnv,
  streamAssistantResponse,
} from '@/lib/ai-client';

interface AiAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  userRole: UserRole;
  prefilledPrompt?: string | null;
}

const SUGGESTED_PROMPTS = [
  'Why is SHP-1045 delayed and what is the revised ETA?',
  'Summarize fleet maintenance and capacity status',
  'Check warehouse staging queue at BAY-04',
];

export function AiAssistantDrawer({
  isOpen,
  onClose,
  userRole,
  prefilledPrompt,
}: AiAssistantDrawerProps) {
  const [messages, setMessages] = useState<AiMessage[]>([
    {
      id: 'welcome-1',
      role: 'assistant',
      content:
        'RouteSphere Assistant ready. Ask about active shipments, delays, fleet capacity, or warehouse queues. Answers are grounded in project records.',
      mode: isAiEnabledInEnv() ? 'live' : 'mock-fallback',
      timestamp: 'Ready',
    },
  ]);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  React.useEffect(() => {
    if (isOpen && prefilledPrompt) {
      setInput(prefilledPrompt);
    }
  }, [isOpen, prefilledPrompt]);

  if (!isOpen) return null;

  const handleSend = async (promptText?: string) => {
    const trimmed = (promptText ?? input).trim();
    if (!trimmed || isStreaming) return;

    setErrorMessage(null);
    if (!promptText) setInput('');

    const userMsg: AiMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const assistantId = `assistant-${Date.now() + 1}`;
    const placeholderMsg: AiMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      feedback: null,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg, placeholderMsg]);
    setIsStreaming(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const result = await streamAssistantResponse({
        prompt: trimmed,
        userRole,
        signal: controller.signal,
        onChunk: (partialText) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: partialText } : m))
          );
        },
      });

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content: result.content,
                sources: result.sources,
                mode: result.mode,
              }
            : m
        )
      );
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: m.content
                    ? `${m.content} [Cancelled by user]`
                    : 'Response cancelled by user.',
                }
              : m
          )
        );
      } else {
        setErrorMessage('Unable to complete AI request. Core logistics workflows remain active.');
      }
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  };

  const handleCancel = () => {
    abortControllerRef.current?.abort();
  };

  const handleFeedback = (messageId: string, vote: 'up' | 'down') => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId ? { ...m, feedback: m.feedback === vote ? null : vote } : m
      )
    );
  };

  return (
    <aside
      role="dialog"
      aria-label="RouteSphere AI Assistant"
      className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl"
    >
      <header className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-4 py-3 text-white">
        <div className="flex items-center gap-2">
          <Bot className="h-5 w-5 text-sky-400" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold">RouteSphere AI Assistant</h2>
            <p className="text-xs text-slate-300">
              Role scope: <span className="font-mono">{userRole}</span>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close AI Assistant"
          className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white focus:outline-none focus:ring-2 focus:ring-sky-400"
        >
          <X className="h-5 w-5" />
        </button>
      </header>

      {!isAiEnabledInEnv() && (
        <div
          role="status"
          className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          <span>
            AI provider disabled (`NEXT_PUBLIC_AI_ENABLED=false`). Using deterministic mock
            fixtures.
          </span>
        </div>
      )}

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm ${
                msg.role === 'user'
                  ? 'bg-sky-600 text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-800'
              }`}
            >
              <p className="whitespace-pre-wrap leading-relaxed">
                {msg.content || (isStreaming ? 'Thinking…' : '')}
              </p>

              {msg.role === 'assistant' && msg.mode === 'mock-fallback' && (
                <span className="mt-2 inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  Deterministic Fallback Fixture
                </span>
              )}

              {msg.sources && msg.sources.length > 0 && (
                <div className="mt-3 border-t border-slate-200 pt-2">
                  <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <Database className="h-3 w-3" aria-hidden="true" />
                    Grounded Sources
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    {msg.sources.map((src) => (
                      <li
                        key={src.id}
                        className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                      >
                        <span className="font-mono font-semibold text-slate-800">{src.label}</span>
                        <span className="block text-[11px] text-slate-500">{src.detail}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {msg.role === 'assistant' && msg.id !== 'welcome-1' && (
              <div className="mt-1 flex items-center gap-2 px-1 text-xs text-slate-500">
                <span>{msg.timestamp}</span>
                <button
                  type="button"
                  onClick={() => handleFeedback(msg.id, 'up')}
                  aria-label="Helpful response"
                  aria-pressed={msg.feedback === 'up'}
                  className={`rounded p-1 hover:bg-slate-100 ${
                    msg.feedback === 'up' ? 'text-emerald-600' : 'text-slate-400'
                  }`}
                >
                  <ThumbsUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleFeedback(msg.id, 'down')}
                  aria-label="Unhelpful response"
                  aria-pressed={msg.feedback === 'down'}
                  className={`rounded p-1 hover:bg-slate-100 ${
                    msg.feedback === 'down' ? 'text-rose-600' : 'text-slate-400'
                  }`}
                >
                  <ThumbsDown className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mx-4 mb-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
        >
          {errorMessage}
        </div>
      )}

      <div className="border-t border-slate-100 px-4 py-2">
        <p className="mb-1.5 text-[11px] font-medium text-slate-500">Quick prompts:</p>
        <div className="flex flex-wrap gap-1.5">
          {SUGGESTED_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isStreaming}
              onClick={() => handleSend(prompt)}
              className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-left text-[11px] text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="flex items-center gap-2 border-t border-slate-200 p-3"
      >
        <label htmlFor="ai-assistant-input" className="sr-only">
          Ask RouteSphere Assistant
        </label>
        <input
          id="ai-assistant-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about shipments, delays, or fleet..."
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
        />
        {isStreaming ? (
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Stop generating"
            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-2 text-sm font-medium text-white hover:bg-rose-700"
          >
            <Square className="h-4 w-4" />
            Stop
          </button>
        ) : (
          <button
            type="submit"
            disabled={!input.trim()}
            aria-label="Send message"
            className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        )}
      </form>
    </aside>
  );
}
