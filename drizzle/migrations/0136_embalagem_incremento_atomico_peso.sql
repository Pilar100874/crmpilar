CREATE OR REPLACE FUNCTION public.estoque_volume_adicionar_item(p_volume uuid, p_produto uuid, p_quantidade numeric, p_codigo text DEFAULT NULL)
RETURNS numeric LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE v public.estoque_separacao_volumes%ROWTYPE; v_item uuid; v_total numeric;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_usuario_interno(auth.uid()) THEN RAISE EXCEPTION 'Não autenticado'; END IF;
  IF p_quantidade IS NULL OR p_quantidade <= 0 OR p_quantidade::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Informe uma quantidade maior que zero'; END IF;
  SELECT * INTO v FROM public.estoque_separacao_volumes WHERE id = p_volume AND estabelecimento_id = public.get_auth_user_estabelecimento_id() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Volume não encontrado nesta empresa'; END IF;
  IF v.fechado_em IS NOT NULL THEN RAISE EXCEPTION 'Volume fechado: reabra o volume para alterar os itens'; END IF;
  SELECT id INTO v_item FROM public.estoque_separacao_volume_itens WHERE volume_id = p_volume AND produto_id = p_produto;
  IF v_item IS NULL THEN
    INSERT INTO public.estoque_separacao_volume_itens(estabelecimento_id,volume_id,produto_id,quantidade,codigo_lido)
    VALUES(v.estabelecimento_id,p_volume,p_produto,p_quantidade,p_codigo) RETURNING quantidade INTO v_total;
  ELSE
    UPDATE public.estoque_separacao_volume_itens SET quantidade = quantidade + p_quantidade, codigo_lido = COALESCE(p_codigo,codigo_lido)
    WHERE id = v_item RETURNING quantidade INTO v_total;
  END IF;
  RETURN v_total;
END $$;
REVOKE ALL ON FUNCTION public.estoque_volume_adicionar_item(uuid,uuid,numeric,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estoque_volume_adicionar_item(uuid,uuid,numeric,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.estoque_volume_invalidar_peso_itens() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.quantidade IS NOT DISTINCT FROM OLD.quantidade AND NEW.produto_id = OLD.produto_id THEN RETURN NEW; END IF;
  UPDATE public.estoque_separacao_volumes SET peso_kg = NULL WHERE id = CASE WHEN TG_OP = 'DELETE' THEN OLD.volume_id ELSE NEW.volume_id END AND fechado_em IS NULL;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
REVOKE ALL ON FUNCTION public.estoque_volume_invalidar_peso_itens() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER estoque_volume_invalidar_peso_itens AFTER INSERT OR UPDATE OR DELETE ON public.estoque_separacao_volume_itens
FOR EACH ROW EXECUTE FUNCTION public.estoque_volume_invalidar_peso_itens();

CREATE OR REPLACE FUNCTION public.estoque_volume_invalidar_peso_embalagem() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.embalagem_id IS DISTINCT FROM OLD.embalagem_id THEN NEW.peso_kg := NULL; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.estoque_volume_invalidar_peso_embalagem() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER zz_estoque_volume_invalidar_peso_embalagem BEFORE UPDATE ON public.estoque_separacao_volumes
FOR EACH ROW EXECUTE FUNCTION public.estoque_volume_invalidar_peso_embalagem();