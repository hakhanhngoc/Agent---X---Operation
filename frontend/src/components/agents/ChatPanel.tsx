/**
 * Chat panel cho /agents/server — floating button + drawer.
 *
 * Guard rails (FE-side):
 *   1. Hiển thị warning rõ ràng về quy tắc read-only ở banner đầu chat
 *   2. Khi LLM trả về action="denied" → render message với style đỏ + icon shield
 *   3. Khi action="run_health_check" → tự động trigger onRunCheck callback
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  Bot,
  Loader2,
  MessageCircle,
  Send,
  ShieldOff,
  User,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useServerAgentChat } from "@/hooks/useServerAgent";
import type {
  ChatAction,
  ChatContext,
  ChatMessage,
} from "@/lib/api/serverAgent";

interface DisplayMessage {
  role: "user" | "assistant" | "system";
  content: string;
  action?: ChatAction;
  deniedReason?: string | null;
  timestamp: number;
}

interface ChatPanelProps {
  context: ChatContext | null;
  onRunCheck: () => void;
  canRunCheck: boolean;
}

export function ChatPanel({ context, onRunCheck, canRunCheck }: ChatPanelProps) {
  const { t } = useTranslation();
  const initialHints = useMemo(() => [
    t("agents.chat.suggestion.run_health"),
    t("agents.chat.suggestion.cpu_status"),
    t("agents.chat.suggestion.severity_check"),
    t("agents.chat.suggestion.explain_recs"),
  ], [t]);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  const chatMut = useServerAgentChat();

  // History sent to LLM — chỉ user + assistant text, không system message
  const conversationHistory = useMemo<ChatMessage[]>(
    () =>
      messages
        .filter((m) => m.role === "user" || m.role === "assistant")
        .map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
    [messages]
  );

  // Auto-scroll bottom on new message
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || chatMut.isPending) return;

    const userMsg: DisplayMessage = {
      role: "user",
      content: trimmed,
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");

    try {
      const res = await chatMut.mutateAsync({
        message: trimmed,
        history: conversationHistory,
        context,
      });

      const aiMsg: DisplayMessage = {
        role: "assistant",
        content: res.reply,
        action: res.action,
        deniedReason: res.denied_reason,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, aiMsg]);

      // Auto-trigger health check khi LLM yêu cầu
      if (res.action === "run_health_check") {
        if (canRunCheck) {
          // Cho user thấy hành động tiếp theo
          setMessages((prev) => [
            ...prev,
            {
              role: "system",
              content: t("agents.chat.triggering_health"),
              timestamp: Date.now(),
            },
          ]);
          onRunCheck();
        } else {
          setMessages((prev) => [
            ...prev,
            {
              role: "system",
              content: t("agents.chat.cannot_trigger"),
              timestamp: Date.now(),
            },
          ]);
        }
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      setMessages((prev) => [
        ...prev,
        {
          role: "system",
          content: t("agents.chat.error_calling", { error: errMsg }),
          timestamp: Date.now(),
        },
      ]);
    }
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-40 h-14 w-14 rounded-full bg-cyan-600 hover:bg-cyan-700 text-white shadow-lg flex items-center justify-center transition-colors"
        title={t("agents.chat.title")}
        aria-label={t("agents.chat.open_aria")}
      >
        <MessageCircle className="h-6 w-6" />
      </button>
    );
  }

  return (
    <div className="fixed bottom-6 right-6 z-40 w-[420px] max-w-[calc(100vw-3rem)] h-[600px] max-h-[calc(100vh-3rem)] bg-white rounded-lg shadow-2xl border border-slate-200 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b border-slate-200 bg-slate-50 rounded-t-lg">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-full bg-cyan-100 flex items-center justify-center">
            <Bot className="h-4 w-4 text-cyan-600" />
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-900">{t("agents.chat.title")}</div>
            <div className="text-[10px] text-slate-500 flex items-center gap-1">
              <ShieldOff className="h-2.5 w-2.5" />
              {t("agents.chat.read_only_banner")}
            </div>
          </div>
        </div>
        <button
          onClick={() => setOpen(false)}
          className="p-1 hover:bg-slate-200 rounded text-slate-500"
          aria-label={t("agents.chat.close_aria")}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Read-only warning banner */}
      <div className="px-3 py-2 bg-amber-50 border-b border-amber-200 text-[11px] text-amber-900 flex items-start gap-1.5">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
        <div>
          Agent <strong>chỉ thực hiện hành động xem</strong> (chạy health check
          read-only, trả lời từ report). Mọi yêu cầu kill/restart/install/sửa file
          đều bị từ chối.
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-3">
        {messages.length === 0 ? (
          <div className="text-center text-xs text-slate-500 py-4">
            <Bot className="h-8 w-8 mx-auto mb-2 text-slate-300" />
            <div className="mb-3">Bắt đầu cuộc trò chuyện với Agent.</div>
            <div className="text-[10px] text-slate-400 mb-2">Gợi ý:</div>
            <div className="flex flex-wrap gap-1.5 justify-center">
              {initialHints.map((h) => (
                <button
                  key={h}
                  onClick={() => sendMessage(h)}
                  disabled={chatMut.isPending}
                  className="text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded transition-colors"
                >
                  {h}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m, idx) => <MessageBubble key={idx} message={m} />)
        )}
        {chatMut.isPending && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Agent đang suy nghĩ…</span>
          </div>
        )}
      </div>

      {/* Context indicator */}
      {context?.selected_server && (
        <div className="px-3 py-1.5 border-t border-slate-200 bg-slate-50 text-[10px] text-slate-500 flex items-center gap-1">
          <span className="font-medium">Context:</span>
          <span className="truncate">
            {context.selected_server.name ?? context.selected_server.ip}
          </span>
          {context.active_report_summary && (
            <span className="ml-auto">
              · report: {context.active_report_summary.overall_status}{" "}
              {context.active_report_summary.health_score}/100
            </span>
          )}
        </div>
      )}

      {/* Input */}
      <form onSubmit={onSubmit} className="p-3 border-t border-slate-200 flex gap-2">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t("agents.chat.input_placeholder")}
          disabled={chatMut.isPending}
          className="flex-1 text-sm"
        />
        <Button
          type="submit"
          disabled={!input.trim() || chatMut.isPending}
          size="sm"
        >
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}

function MessageBubble({ message }: { message: DisplayMessage }) {
  if (message.role === "system") {
    return (
      <div className="text-center text-[10px] text-slate-500 italic py-1">
        {message.content}
      </div>
    );
  }

  const isUser = message.role === "user";
  const isDenied = message.action === "denied";
  const isRunCheck = message.action === "run_health_check";

  return (
    <div className={`flex gap-2 ${isUser ? "flex-row-reverse" : ""}`}>
      <div
        className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 ${
          isUser ? "bg-slate-200" : isDenied ? "bg-red-100" : "bg-cyan-100"
        }`}
      >
        {isUser ? (
          <User className="h-3.5 w-3.5 text-slate-600" />
        ) : isDenied ? (
          <ShieldOff className="h-3.5 w-3.5 text-red-600" />
        ) : (
          <Bot className="h-3.5 w-3.5 text-cyan-600" />
        )}
      </div>
      <div
        className={`max-w-[80%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap ${
          isUser
            ? "bg-cyan-600 text-white"
            : isDenied
            ? "bg-red-50 border border-red-200 text-red-900"
            : "bg-slate-100 text-slate-900"
        }`}
      >
        {isDenied && (
          <div className="text-[10px] font-bold text-red-700 mb-1 flex items-center gap-1">
            <ShieldOff className="h-3 w-3" /> HÀNH ĐỘNG BỊ CHẶN
          </div>
        )}
        {isRunCheck && !isUser && (
          <div className="text-[10px] font-bold text-cyan-700 mb-1">
            ⚡ Sẽ trigger health check
          </div>
        )}
        <div>{message.content}</div>
        {isDenied && message.deniedReason && (
          <div className="text-[10px] text-red-700 mt-1 opacity-75">
            Lý do: {message.deniedReason}
          </div>
        )}
      </div>
    </div>
  );
}
