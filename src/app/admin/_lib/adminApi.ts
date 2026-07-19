// 管理画面クライアント用の薄い fetch ラッパ
import type { Guide, ModelConfig } from "@/lib/types";

export interface StudyDTO {
  id: string;
  title: string;
  purpose: string;
  audience: string;
  guide: Guide;
  model_config: ModelConfig;
  status: string;
  locale: string;
  created_at: number;
}

export interface TemplateDTO {
  id: string;
  use_case: string;
  title: string;
  description: string;
  guide: Guide;
  tone: string;
  locale: string;
}

export interface SessionDTO {
  id: string;
  status: string;
  phase: string;
  question_index: number;
  total_questions: number;
  started_at: number;
  updated_at: number;
  duration_ms: number;
  has_answer: boolean;
  turns: Array<{
    id: number;
    role: string;
    content: string;
    question_key: string | null;
    meta: Record<string, unknown>;
    ts: number;
  }>;
}

export interface CostEstimateDTO {
  sessionCount: number;
  usd: number;
  jpy: number;
}

export interface SynthesisDTO {
  id: string;
  study_id: string;
  themes: unknown;
  quotes: unknown;
  report_md: string;
  model: string | null;
  token_cost: unknown;
  created_at: number;
}

class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(body.error ?? `リクエストに失敗しました(${res.status})`, res.status);
  }
  return body as T;
}

export { ApiError };

export const adminApi = {
  login: (password: string) => req<{ ok: true }>("/api/admin/login", { method: "POST", body: JSON.stringify({ password }) }),
  logout: () => req<{ ok: true }>("/api/admin/logout", { method: "POST" }),
  listStudies: () => req<{ studies: StudyDTO[] }>("/api/studies"),
  createStudy: (input: Partial<StudyDTO> & { guide: Guide }) =>
    req<{ study: StudyDTO }>("/api/studies", { method: "POST", body: JSON.stringify(input) }),
  getStudy: (id: string) => req<{ study: StudyDTO }>(`/api/studies/${id}`),
  updateStudy: (id: string, patch: Partial<StudyDTO>) =>
    req<{ study: StudyDTO }>(`/api/studies/${id}`, { method: "PUT", body: JSON.stringify(patch) }),
  deleteStudy: (id: string) => req<{ ok: true }>(`/api/studies/${id}`, { method: "DELETE" }),
  distribute: (id: string) =>
    req<{ participant_token: string; url: string; generic_url: string }>(`/api/studies/${id}/distribute`, {
      method: "POST",
    }),
  listSessions: (id: string) => req<{ sessions: SessionDTO[] }>(`/api/studies/${id}/sessions`),
  costEstimate: (id: string) => req<{ estimate: CostEstimateDTO }>(`/api/studies/${id}/cost`),
  getSynthesis: (id: string) => req<{ synthesis: SynthesisDTO }>(`/api/studies/${id}/synthesis`),
  runSynthesis: (id: string) =>
    req<{ report: string; synthesisId: string }>(`/api/studies/${id}/synthesis`, { method: "POST" }),
  listTemplates: () => req<{ templates: TemplateDTO[] }>("/api/templates"),
};
