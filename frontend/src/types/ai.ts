export type AiContextType =
  | "dashboard"
  | "transactions"
  | "transaction"
  | "replay"
  | "graph"
  | "accounts"
  | "account"
  | "alerts"
  | "alert"
  | "explainability"
  | "investigations"
  | "case"
  | "reports"
  | "report"
  | "datasets"
  | "dataset"
  | "ml_lab"
  | "evaluation"
  | "general";

export interface AssistantContextInput {
  context_type: AiContextType;
  context_id?: string | null;
  label?: string | null;
  route?: string | null;
}

export interface EvidenceReferenceDTO {
  kind: string;
  id: string;
  label: string;
  href: string;
  scope?: string | null;
}

export interface AiMessageDTO {
  id: string;
  conversation_id: string;
  role: "user" | "assistant";
  content: string;
  context_metadata: Record<string, unknown>;
  verified_evidence_references: EvidenceReferenceDTO[];
  tool_calls_summary: Array<Record<string, unknown>>;
  generation_status: "streaming" | "completed" | "cancelled" | "failed" | "interrupted";
  model_identifier?: string | null;
  request_id?: string | null;
  prompt_tokens?: number | null;
  output_tokens?: number | null;
  error_code?: string | null;
  error_message?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AiConversationSummaryDTO {
  id: string;
  title: string;
  active_context_type?: string | null;
  active_context_id?: string | null;
  active_context_label?: string | null;
  last_message_at: string;
  created_at: string;
  updated_at: string;
  message_count: number;
  last_message_preview?: string | null;
}

export interface AiConversationDetailDTO {
  conversation: AiConversationSummaryDTO;
  messages: AiMessageDTO[];
}

export interface AiSuggestedQuestionDTO {
  label: string;
  prompt: string;
  context_type: string;
}

export interface AiStatusDTO {
  configured: boolean;
  model: string;
  prompt_version: string;
  max_input_chars: number;
  rate_limit_per_min: number;
  streaming_supported: boolean;
  note: string;
}

export interface AiStreamCallbacks {
  onMeta?: (payload: {
    conversation_id: string;
    conversation_title?: string;
    request_id: string;
    assistant_message_id: string;
    user_message?: AiMessageDTO;
    model?: string;
  }) => void;
  onStatus?: (payload: { stage: string; label: string; tools?: string[] }) => void;
  onDelta?: (text: string) => void;
  onDone?: (payload: {
    conversation_id: string;
    assistant_message: AiMessageDTO;
    idempotent_replay?: boolean;
  }) => void;
  onCancelled?: (payload: {
    conversation_id: string;
    assistant_message: AiMessageDTO;
  }) => void;
  onError?: (payload: {
    conversation_id?: string | null;
    assistant_message_id?: string | null;
    code: string;
    message: string;
  }) => void;
}
