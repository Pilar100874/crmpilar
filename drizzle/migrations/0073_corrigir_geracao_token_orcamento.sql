CREATE OR REPLACE FUNCTION public.generate_orcamento_token()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_token text;
  token_exists boolean;
BEGIN
  LOOP
    new_token := encode(extensions.gen_random_bytes(24), 'hex');
    SELECT EXISTS(
      SELECT 1
      FROM public.orcamentos
      WHERE token_compartilhamento = new_token
    ) INTO token_exists;
    IF NOT token_exists THEN
      RETURN new_token;
    END IF;
  END LOOP;
END;
$$;