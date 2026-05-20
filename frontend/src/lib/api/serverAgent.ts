import axios from "axios";
import type {
  CheckResponse,
  HistorySummary,
  ServerHealthReport,
  ServerInput,
} from "@/types/serverAgent";

// Python service chạy port riêng, FE call qua `/agent-api` Vite proxy.
// Production sẽ map qua nginx tới port Python service.
const agentClient = axios.create({
  baseURL: "/agent-api",
  headers: { "Content-Type": "application/json" },
  timeout: 120_000, // SSH collect + LLM có thể mất 30-60s
});

export const serverAgentApi = {
  check: async (input: ServerInput): Promise<CheckResponse> => {
    const { data } = await agentClient.post<CheckResponse>("/check", input);
    return data;
  },
  history: async (limit = 20): Promise<HistorySummary[]> => {
    const { data } = await agentClient.get<HistorySummary[]>(`/history?limit=${limit}`);
    return data;
  },
  getHistoryItem: async (id: string): Promise<ServerHealthReport> => {
    const { data } = await agentClient.get<ServerHealthReport>(`/history/${id}`);
    return data;
  },
  deleteHistoryItem: async (id: string): Promise<void> => {
    await agentClient.delete(`/history/${id}`);
  },
  health: async (): Promise<{ status: string; history_count: number }> => {
    const { data } = await agentClient.get("/healthz");
    return data;
  },

  chat: async (req: ChatRequest): Promise<ChatResponse> => {
    const { data } = await agentClient.post<ChatResponse>("/chat", req);
    return data;
  },
};

// ─── Chat types ────────────────────────────────────────────────────

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export type ChatAction = "run_health_check" | "answer_from_context" | "denied" | null;

export interface ChatContext {
  selected_server?: {
    ip: string;
    hostname?: string | null;
    name?: string;
    os?: string | null;
  } | null;
  active_report_summary?: {
    overall_status: string;
    health_score: number;
    check_timestamp: string;
    issues_count: number;
    top_issues?: Array<{ severity: string; category: string; title: string }>;
  } | null;
  recent_history?: Array<{
    server_ip: string;
    hostname?: string | null;
    overall_status: string;
    health_score: number;
    checked_at: string;
  }>;
}

export interface ChatRequest {
  message: string;
  history: ChatMessage[];
  context: ChatContext | null;
}

export interface ChatResponse {
  reply: string;
  action: ChatAction;
  denied_reason?: string | null;
  usage?: {
    model?: string | null;
    input_tokens: number;
    output_tokens: number;
    total_tokens: number;
    skipped: boolean;
    skip_reason?: string | null;
    estimated_cost_usd?: number | null;
  } | null;
}
