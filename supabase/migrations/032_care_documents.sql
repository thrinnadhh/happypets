-- supabase/migrations/032_care_documents.sql
-- Care guide PDF documents & written guides gated by WhatsApp OTP + Privacy/Responsibility consent

CREATE TABLE IF NOT EXISTS public.care_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  doc_type TEXT NOT NULL CHECK (doc_type IN ('pdf', 'written')),
  category TEXT NOT NULL DEFAULT 'general' CHECK (category IN ('feeding', 'fever', 'ticks_fleas', 'digestive', 'skin_coat', 'ears_eyes', 'dehydration', 'general')),
  pet_types TEXT[] NOT NULL DEFAULT ARRAY['dog']::TEXT[],
  summary TEXT,
  body_content TEXT,
  pdf_url TEXT,
  pdf_key TEXT,
  pdf_size_bytes INTEGER,
  author_name TEXT NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  verified_whatsapp_phone TEXT NOT NULL,
  otp_verified_at TIMESTAMPTZ NOT NULL,
  accepted_privacy_policy BOOLEAN NOT NULL CHECK (accepted_privacy_policy = true),
  accepted_responsibility BOOLEAN NOT NULL CHECK (accepted_responsibility = true),
  consent_version TEXT NOT NULL DEFAULT 'v1.0',
  consent_statement TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review', 'published', 'rejected')),
  admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT care_documents_content_check CHECK (
    (doc_type = 'pdf' AND pdf_url IS NOT NULL AND pdf_url <> '') OR
    (doc_type = 'written' AND body_content IS NOT NULL AND LENGTH(TRIM(body_content)) >= 20)
  )
);

CREATE INDEX IF NOT EXISTS idx_care_documents_status_created
  ON public.care_documents (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_care_documents_pet_types_gin
  ON public.care_documents USING GIN (pet_types);

DROP TRIGGER IF EXISTS trg_care_documents_updated_at ON public.care_documents;
CREATE TRIGGER trg_care_documents_updated_at
  BEFORE UPDATE ON public.care_documents
  FOR EACH ROW EXECUTE FUNCTION public.touch_care_hub_updated_at();

ALTER TABLE public.care_documents ENABLE ROW LEVEL SECURITY;

-- IMPORTANT: Public reads go through Worker /api/catalog/care-hub which omits verified_whatsapp_phone.
-- Direct table SELECT is restricted to approved admins and document owners for privacy.
DROP POLICY IF EXISTS "Admins can view all care documents" ON public.care_documents;
CREATE POLICY "Admins can view all care documents"
  ON public.care_documents FOR SELECT TO authenticated
  USING (public.is_approved_admin());

DROP POLICY IF EXISTS "Owners can view own care documents" ON public.care_documents;
CREATE POLICY "Owners can view own care documents"
  ON public.care_documents FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins can update care documents" ON public.care_documents;
CREATE POLICY "Admins can update care documents"
  ON public.care_documents FOR UPDATE TO authenticated
  USING (public.is_approved_admin())
  WITH CHECK (public.is_approved_admin());

DROP POLICY IF EXISTS "Admins can delete care documents" ON public.care_documents;
CREATE POLICY "Admins can delete care documents"
  ON public.care_documents FOR DELETE TO authenticated
  USING (public.is_approved_admin());
