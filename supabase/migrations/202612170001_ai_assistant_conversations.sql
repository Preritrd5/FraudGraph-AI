-- =============================================================================
-- FraudGraph AI — Migration 0005: Gemini AI Assistant Conversations & Messages
-- Non-destructive additive tables supporting persistent per-user AI copilot
-- conversations, context metadata, grounded evidence citations, streaming state,
-- token telemetry, strict owner Row Level Security, and request idempotency.
-- =============================================================================

-- 1. User-Owned AI Conversations
CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 200),
  active_context_type TEXT CHECK (
    active_context_type IS NULL OR active_context_type IN (
      'dashboard', 'transactions', 'transaction', 'replay', 'graph',
      'accounts', 'account', 'alerts', 'alert', 'explainability',
      'investigations', 'case', 'reports', 'report', 'datasets',
      'dataset', 'ml_lab', 'evaluation', 'general'
    )
  ),
  active_context_id TEXT CHECK (active_context_id IS NULL OR char_length(active_context_id) <= 160),
  active_context_label TEXT CHECK (active_context_label IS NULL OR char_length(active_context_label) <= 200),
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_conversations_user_recent
  ON public.ai_conversations(user_id, last_message_at DESC)
  WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_ai_conversations_user_updated
  ON public.ai_conversations(user_id, updated_at DESC);

DROP TRIGGER IF EXISTS trg_ai_conversations_updated_at ON public.ai_conversations;
CREATE TRIGGER trg_ai_conversations_updated_at
  BEFORE UPDATE ON public.ai_conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. User-Owned AI Conversation Messages
CREATE TABLE IF NOT EXISTS public.ai_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL CHECK (char_length(content) <= 40000),
  context_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  verified_evidence_references JSONB NOT NULL DEFAULT '[]'::jsonb,
  tool_calls_summary JSONB NOT NULL DEFAULT '[]'::jsonb,
  generation_status TEXT NOT NULL DEFAULT 'completed' CHECK (
    generation_status IN ('streaming', 'completed', 'cancelled', 'failed', 'interrupted')
  ),
  model_identifier TEXT CHECK (model_identifier IS NULL OR char_length(model_identifier) <= 120),
  request_id UUID,
  prompt_tokens INTEGER CHECK (prompt_tokens IS NULL OR prompt_tokens >= 0),
  output_tokens INTEGER CHECK (output_tokens IS NULL OR output_tokens >= 0),
  error_code TEXT CHECK (error_code IS NULL OR char_length(error_code) <= 80),
  error_message TEXT CHECK (error_message IS NULL OR char_length(error_message) <= 600),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_messages_conv_order
  ON public.ai_messages(conversation_id, created_at ASC, id ASC);

CREATE INDEX IF NOT EXISTS idx_ai_messages_user_recent
  ON public.ai_messages(user_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_ai_messages_idempotent_request
  ON public.ai_messages(user_id, request_id, role)
  WHERE request_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_ai_messages_updated_at ON public.ai_messages;
CREATE TRIGGER trg_ai_messages_updated_at
  BEFORE UPDATE ON public.ai_messages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Least-Privilege Grants & Strict Owner Row Level Security
REVOKE ALL ON public.ai_conversations, public.ai_messages FROM anon;
REVOKE ALL ON public.ai_conversations, public.ai_messages FROM authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_conversations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_messages TO authenticated;
GRANT ALL ON public.ai_conversations, public.ai_messages TO service_role;

ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ai_conversations_owner_select ON public.ai_conversations;
CREATE POLICY ai_conversations_owner_select ON public.ai_conversations
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS ai_conversations_owner_insert ON public.ai_conversations;
CREATE POLICY ai_conversations_owner_insert ON public.ai_conversations
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS ai_conversations_owner_update ON public.ai_conversations;
CREATE POLICY ai_conversations_owner_update ON public.ai_conversations
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS ai_conversations_owner_delete ON public.ai_conversations;
CREATE POLICY ai_conversations_owner_delete ON public.ai_conversations
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS ai_messages_owner_select ON public.ai_messages;
CREATE POLICY ai_messages_owner_select ON public.ai_messages
  FOR SELECT TO authenticated
  USING (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.ai_conversations c
      WHERE c.id = conversation_id AND c.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS ai_messages_owner_insert ON public.ai_messages;
CREATE POLICY ai_messages_owner_insert ON public.ai_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.ai_conversations c
      WHERE c.id = conversation_id AND c.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS ai_messages_owner_update ON public.ai_messages;
CREATE POLICY ai_messages_owner_update ON public.ai_messages
  FOR UPDATE TO authenticated
  USING (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.ai_conversations c
      WHERE c.id = conversation_id AND c.user_id = (select auth.uid())
    )
  )
  WITH CHECK (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.ai_conversations c
      WHERE c.id = conversation_id AND c.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS ai_messages_owner_delete ON public.ai_messages;
CREATE POLICY ai_messages_owner_delete ON public.ai_messages
  FOR DELETE TO authenticated
  USING (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.ai_conversations c
      WHERE c.id = conversation_id AND c.user_id = (select auth.uid())
    )
  );
