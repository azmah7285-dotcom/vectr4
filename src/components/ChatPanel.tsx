import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import { ChatMessage } from '../types/game';

interface ChatPanelProps {
  messages: ChatMessage[];
  chatOpen: boolean;
  prefill: string;
  onSend: (text: string) => void;
  onClose: () => void;
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  messages,
  chatOpen,
  prefill,
  onSend,
  onClose,
}) => {
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [nowMs, setNowMs] = useState(() => performance.now());

  useEffect(() => {
    if (chatOpen) {
      setDraft(prefill);
      setTimeout(() => {
        inputRef.current?.focus();
        if (prefill && inputRef.current) {
          inputRef.current.setSelectionRange(prefill.length, prefill.length);
        }
      }, 15);
    } else {
      setDraft('');
    }
  }, [chatOpen, prefill]);

  useEffect(() => {
    if (chatOpen && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, chatOpen]);

  useEffect(() => {
    if (chatOpen) return;
    const id = window.setInterval(() => setNowMs(performance.now()), 500);
    return () => window.clearInterval(id);
  }, [chatOpen]);

  const visibleClosedMessages = messages
    .filter((m) => nowMs - m.timestamp < 7500)
    .slice(-5);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (draft.trim()) {
      onSend(draft);
    }
    setDraft('');
    onClose();
  };

  if (!chatOpen) {
    if (visibleClosedMessages.length === 0) {
      return null;
    }
    return (
      <div className="absolute bottom-44 left-5 w-84 pointer-events-none flex flex-col gap-1">
        <div className="bg-slate-950/70 border border-white/10 rounded-lg px-3 py-2 space-y-1">
          {visibleClosedMessages.map((m) => (
            <div key={m.id} className="text-xs leading-snug break-words">
              <span
                className={`font-semibold mr-1.5 ${
                  m.kind === 'player'
                    ? 'text-sky-400'
                    : m.kind === 'system'
                    ? 'text-emerald-400'
                    : 'text-slate-300'
                }`}
              >
                {m.sender}:
              </span>
              <span className="text-slate-200">{m.text}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      data-ui-panel="true"
      className="absolute bottom-44 left-5 w-88 pointer-events-auto bg-slate-950/94 border border-white/15 rounded-xl p-3 shadow-2xl"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-white/10">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
          <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
          <span>Arena Chat</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          title="Close Chat (Esc)"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div
        ref={scrollRef}
        className="max-h-40 overflow-y-auto space-y-1.5 pr-1 mb-2.5 text-xs"
      >
        {messages.length === 0 ? (
          <div className="text-slate-500 text-[11px] py-2">
            Type a message below to chat with arena bots.
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="leading-snug break-words">
              <span
                className={`font-semibold mr-1.5 ${
                  m.kind === 'player'
                    ? 'text-sky-400'
                    : m.kind === 'system'
                    ? 'text-emerald-400'
                    : 'text-slate-300'
                }`}
              >
                {m.sender}:
              </span>
              <span
                className={
                  m.kind === 'system' ? 'text-slate-400' : 'text-slate-100'
                }
              >
                {m.text}
              </span>
            </div>
          ))
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
        <input
          ref={inputRef}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') {
              e.preventDefault();
              onClose();
            }
          }}
          placeholder="Message arena bots..."
          className="flex-1 bg-slate-900 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
        />
        <button
          type="submit"
          className="p-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors cursor-pointer"
          title="Send (Enter)"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
};
