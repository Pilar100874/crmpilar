ALTER TABLE public.produtos ADD COLUMN IF NOT EXISTS exige_leitura_separacao boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.produtos.exige_leitura_separacao IS 'The product may only be picked after its QR or barcode was read at the stop.';

ALTER TABLE public.estoque_separacao_travas ADD COLUMN IF NOT EXISTS leitura_em timestamptz;
COMMENT ON COLUMN public.estoque_separacao_travas.leitura_em IS 'When the operator holding this lock read the product code; cleared with the lock.';

ALTER TABLE public.estoque_separacao_etapas DROP CONSTRAINT IF EXISTS estoque_separacao_etapas_etapa_check;
ALTER TABLE public.estoque_separacao_etapas ADD CONSTRAINT estoque_separacao_etapas_etapa_check
  CHECK (etapa = ANY (ARRAY['pedido_escolhido','vaga_definida','coleta','conclusao','ajuste','leitura']));

-- Whether a read text is one of the product's codes (or carries its id, as in a QR link).
CREATE OR REPLACE FUNCTION public.estoque_produto_confere_codigo(p_produto uuid, p_codigo text)
RETURNS boolean LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT length(btrim(coalesce(p_codigo, ''))) > 0 AND EXISTS (
    SELECT 1 FROM public.produtos p
    WHERE p.id = p_produto AND (
      position(p.id::text in lower(p_codigo)) > 0
      OR lower(btrim(p_codigo)) = ANY (ARRAY(
        SELECT lower(btrim(c)) FROM unnest(ARRAY[p.codigo::text, p.sku_secundario, p.ean_13::text, p.ean_14_1::text, p.ean_14_2::text, p.gtin::text]) c
        WHERE c IS NOT NULL AND btrim(c) <> ''))
    ));
$$;

-- Records that the operator read the code of a product he is about to pick for an order.
CREATE OR REPLACE FUNCTION public.estoque_registrar_leitura(p_orcamento uuid, p_produto uuid, p_codigo text)
RETURNS boolean LANGUAGE plpgsql SET search_path TO 'public' AS $function$
DECLARE v_est uuid; v_usuario uuid; v_outro text;
BEGIN
  v_est := public.get_auth_user_estabelecimento_id();
  v_usuario := public.get_current_usuario_id_safe();
  IF v_est IS NULL OR v_usuario IS NULL OR NOT public.is_usuario_interno(auth.uid()) THEN
    RAISE EXCEPTION 'Usuário interno não identificado';
  END IF;
  PERFORM 1 FROM public.orcamentos WHERE id = p_orcamento AND estabelecimento_id = v_est AND etapa IN ('pedido', 'a_faturar');
  IF NOT FOUND THEN RAISE EXCEPTION 'Este pedido não está liberado para separação'; END IF;
  PERFORM 1 FROM public.orcamento_itens WHERE orcamento_id = p_orcamento AND produto_id = p_produto;
  IF NOT FOUND THEN RAISE EXCEPTION 'Este produto não faz parte do pedido'; END IF;
  IF NOT public.estoque_produto_confere_codigo(p_produto, left(coalesce(p_codigo, ''), 500)) THEN
    RAISE EXCEPTION 'O código lido não é deste produto';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('estoque_separacao:' || v_est::text, 0));
  SELECT COALESCE(u.nome, 'outro operador') INTO v_outro
  FROM public.estoque_separacao_travas t LEFT JOIN public.usuarios u ON u.id = t.usuario_id
  WHERE t.orcamento_id = p_orcamento AND t.produto_id = p_produto AND t.usuario_id <> v_usuario AND t.travado_em >= now() - interval '15 minutes';
  IF v_outro IS NOT NULL THEN RAISE EXCEPTION 'Este item está sendo separado por %', v_outro; END IF;
  DELETE FROM public.estoque_separacao_travas WHERE orcamento_id = p_orcamento AND produto_id = p_produto AND usuario_id <> v_usuario;
  INSERT INTO public.estoque_separacao_travas (estabelecimento_id, orcamento_id, produto_id, usuario_id, leitura_em)
  VALUES (v_est, p_orcamento, p_produto, v_usuario, now())
  ON CONFLICT (orcamento_id, produto_id) DO UPDATE SET travado_em = now(), leitura_em = now();
  INSERT INTO public.estoque_separacao_etapas (estabelecimento_id, orcamento_id, etapa, usuario_id, detalhes)
  VALUES (v_est, p_orcamento, 'leitura', v_usuario, jsonb_build_object('produto_id', p_produto, 'codigo', left(btrim(p_codigo), 80)));
  RETURN true;
END $function$;
REVOKE ALL ON FUNCTION public.estoque_registrar_leitura(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estoque_registrar_leitura(uuid, uuid, text) TO authenticated;

-- A product that requires reading is only picked by the operator who read its code at this stop.
CREATE OR REPLACE FUNCTION public.estoque_coleta_exige_leitura()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_orcamento uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.produtos p WHERE p.id = NEW.produto_id AND p.exige_leitura_separacao) THEN RETURN NEW; END IF;
  SELECT orcamento_id INTO v_orcamento FROM public.estoque_separacoes WHERE id = NEW.separacao_id;
  IF NOT EXISTS (
    SELECT 1 FROM public.estoque_separacao_travas t
    WHERE t.orcamento_id = v_orcamento AND t.produto_id = NEW.produto_id AND t.usuario_id = NEW.coletado_por
      AND t.leitura_em >= now() - interval '15 minutes'
  ) THEN
    RAISE EXCEPTION 'Este produto só pode ser separado depois da leitura do código dele (QR ou código de barras), na tela Separação de pedidos';
  END IF;
  RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS estoque_coleta_exige_leitura ON public.estoque_separacao_coletas;
CREATE TRIGGER estoque_coleta_exige_leitura BEFORE INSERT ON public.estoque_separacao_coletas
  FOR EACH ROW EXECUTE FUNCTION public.estoque_coleta_exige_leitura();