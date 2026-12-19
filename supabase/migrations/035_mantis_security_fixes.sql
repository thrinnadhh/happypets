-- supabase/migrations/035_mantis_security_fixes.sql
-- Fixes from Mantis security audit:
--   1. Prevent self privilege escalation on public.profiles (role / approved columns)
--   2. Atomic WhatsApp OTP attempt counter RPC to eliminate brute-force race conditions

-- 1. Guard profiles.role and profiles.approved against non-superadmin updates
CREATE OR REPLACE FUNCTION public.guard_profile_privilege_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (NEW.role IS DISTINCT FROM OLD.role OR NEW.approved IS DISTINCT FROM OLD.approved) THEN
    -- Allow service_role (backend/migrations) and approved superadmins only
    IF COALESCE(auth.role(), '') <> 'service_role' AND NOT public.is_superadmin() THEN
      RAISE EXCEPTION 'Not authorized to modify role or approval status'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profile_privilege_columns ON public.profiles;
CREATE TRIGGER trg_guard_profile_privilege_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profile_privilege_columns();

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE
  USING (auth.uid() = id OR public.is_superadmin())
  WITH CHECK (
    public.is_superadmin()
    OR (
      auth.uid() = id
      AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
      AND approved = (SELECT p.approved FROM public.profiles p WHERE p.id = auth.uid())
    )
  );

-- 2. Atomic WhatsApp OTP attempt counter increment
CREATE OR REPLACE FUNCTION public.increment_whatsapp_otp_attempt(
  p_challenge_id UUID,
  p_max_attempts INT DEFAULT 5
)
RETURNS INT
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.whatsapp_otp_challenges
  SET attempts = attempts + 1
  WHERE id = p_challenge_id
    AND consumed = false
    AND expires_at > now()
    AND attempts < p_max_attempts
  RETURNING attempts;
$$;

REVOKE ALL ON FUNCTION public.increment_whatsapp_otp_attempt(UUID, INT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.increment_whatsapp_otp_attempt(UUID, INT) FROM anon;
REVOKE ALL ON FUNCTION public.increment_whatsapp_otp_attempt(UUID, INT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.increment_whatsapp_otp_attempt(UUID, INT) TO service_role;
