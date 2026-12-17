CREATE OR REPLACE FUNCTION public.estoque_setor_garantir_deposito() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_unidade uuid; v_nome text; v_dep uuid;
BEGIN
  IF NEW.unidade_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.unidades WHERE id = NEW.unidade_id) THEN RETURN NEW; END IF;
  IF NEW.deposito_id IS NOT NULL THEN
    SELECT unidade_id, nome INTO v_unidade, v_nome FROM public.estoque_depositos WHERE id = NEW.deposito_id;
    IF v_unidade IS DISTINCT FROM NEW.unidade_id THEN
      -- The warehouse follows its drawing to the new unit when nothing else uses it and the name is free there.
      IF NOT EXISTS (SELECT 1 FROM public.estoque_setores WHERE deposito_id = NEW.deposito_id AND id <> NEW.id)
         AND NOT EXISTS (SELECT 1 FROM public.estoque_depositos WHERE unidade_id = NEW.unidade_id AND lower(btrim(nome)) = lower(btrim(v_nome))) THEN
        UPDATE public.estoque_depositos SET unidade_id = NEW.unidade_id WHERE id = NEW.deposito_id;
      ELSE
        NEW.deposito_id := NULL;
      END IF;
    END IF;
  END IF;
  IF NEW.deposito_id IS NULL THEN
    SELECT id INTO v_dep FROM public.estoque_depositos WHERE unidade_id = NEW.unidade_id AND lower(btrim(nome)) = lower(btrim(NEW.nome));
    IF v_dep IS NULL THEN
      INSERT INTO public.estoque_depositos (estabelecimento_id, unidade_id, nome) VALUES (NEW.estabelecimento_id, NEW.unidade_id, btrim(NEW.nome)) RETURNING id INTO v_dep;
    END IF;
    NEW.deposito_id := v_dep;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS y_estoque_setor_garantir_deposito ON public.estoque_setores;
CREATE TRIGGER y_estoque_setor_garantir_deposito BEFORE INSERT OR UPDATE OF nome, unidade_id, deposito_id ON public.estoque_setores
FOR EACH ROW EXECUTE FUNCTION public.estoque_setor_garantir_deposito();

CREATE OR REPLACE FUNCTION public.estoque_deposito_sincronizar_nome() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_TABLE_NAME = 'estoque_depositos' THEN
    IF (SELECT count(*) FROM public.estoque_setores WHERE deposito_id = NEW.id) = 1 THEN
      UPDATE public.estoque_setores SET nome = btrim(NEW.nome) WHERE deposito_id = NEW.id AND nome IS DISTINCT FROM btrim(NEW.nome);
    END IF;
  ELSIF NEW.deposito_id IS NOT NULL AND (SELECT count(*) FROM public.estoque_setores WHERE deposito_id = NEW.deposito_id) = 1 THEN
    UPDATE public.estoque_depositos SET nome = btrim(NEW.nome) WHERE id = NEW.deposito_id AND btrim(nome) IS DISTINCT FROM btrim(NEW.nome);
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS estoque_deposito_sincronizar_nome ON public.estoque_depositos;
CREATE TRIGGER estoque_deposito_sincronizar_nome AFTER UPDATE OF nome ON public.estoque_depositos
FOR EACH ROW WHEN (OLD.nome IS DISTINCT FROM NEW.nome) EXECUTE FUNCTION public.estoque_deposito_sincronizar_nome();
DROP TRIGGER IF EXISTS estoque_setor_sincronizar_nome_deposito ON public.estoque_setores;
CREATE TRIGGER estoque_setor_sincronizar_nome_deposito AFTER UPDATE OF nome ON public.estoque_setores
FOR EACH ROW WHEN (OLD.nome IS DISTINCT FROM NEW.nome) EXECUTE FUNCTION public.estoque_deposito_sincronizar_nome();

CREATE OR REPLACE FUNCTION public.estoque_deposito_proteger_desenho() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.unidades WHERE id = OLD.unidade_id)
     AND EXISTS (SELECT 1 FROM public.estoque_setores WHERE deposito_id = OLD.id) THEN
    RAISE EXCEPTION 'Este depósito tem desenho e endereços nas Localizações 3D. Exclua-o por lá.';
  END IF;
  RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS estoque_deposito_proteger_desenho ON public.estoque_depositos;
CREATE TRIGGER estoque_deposito_proteger_desenho BEFORE DELETE ON public.estoque_depositos
FOR EACH ROW EXECUTE FUNCTION public.estoque_deposito_proteger_desenho();

CREATE OR REPLACE FUNCTION public.estoque_setor_excluir_deposito() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.deposito_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.estoque_setores WHERE deposito_id = OLD.deposito_id) THEN
    DELETE FROM public.estoque_depositos WHERE id = OLD.deposito_id;
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS estoque_setor_excluir_deposito ON public.estoque_setores;
CREATE TRIGGER estoque_setor_excluir_deposito AFTER DELETE ON public.estoque_setores
FOR EACH ROW EXECUTE FUNCTION public.estoque_setor_excluir_deposito();

REVOKE ALL ON FUNCTION public.estoque_setor_garantir_deposito(), public.estoque_deposito_sincronizar_nome(), public.estoque_deposito_proteger_desenho(), public.estoque_setor_excluir_deposito() FROM PUBLIC, anon, authenticated;

-- User-facing messages now say "depósito".
DO $$
DECLARE r record; d text; n text;
BEGIN
  FOR r IN SELECT p.oid FROM pg_proc p JOIN pg_namespace ns ON ns.oid = p.pronamespace
           WHERE ns.nspname = 'public' AND p.proname IN ('estoque_confirmar_coleta','estoque_expandir_setor','estoque_setor_definir_unidade','estoque_setor_validar_deposito') LOOP
    d := pg_get_functiondef(r.oid);
    n := replace(replace(replace(replace(replace(d, 'no setor %', 'no depósito %'), 'limite do setor', 'limite do depósito'), 'posições por setor', 'posições por depósito'), 'empresa do setor', 'empresa do depósito'), 'à unidade deste setor', 'a esta unidade');
    IF n <> d THEN EXECUTE n; END IF;
  END LOOP;
END $$;