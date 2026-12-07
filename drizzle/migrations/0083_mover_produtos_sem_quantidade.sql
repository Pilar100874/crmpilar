CREATE OR REPLACE FUNCTION public.estoque_mover_produtos(p_origem uuid, p_destino uuid, p_produto uuid DEFAULT NULL::uuid, p_quantidade numeric DEFAULT NULL::numeric)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_est uuid;
  v_origem RECORD;
  v_destino RECORD;
  v_destino_produto RECORD;
  v_quantidade numeric;
  v_movidos integer := 0;
BEGIN
  v_est := public.get_auth_user_estabelecimento_id();
  IF v_est IS NULL OR public.get_current_usuario_id_safe() IS NULL OR NOT public.is_usuario_interno(auth.uid()) THEN
    RAISE EXCEPTION 'Usuário interno não identificado';
  END IF;
  IF p_origem = p_destino THEN
    RAISE EXCEPTION 'Escolha um destino diferente da origem';
  END IF;
  IF p_produto IS NULL AND p_quantidade IS NOT NULL THEN
    RAISE EXCEPTION 'Para mover tudo, não informe quantidade avulsa';
  END IF;
  IF p_quantidade IS NOT NULL AND p_quantidade <= 0 THEN
    RAISE EXCEPTION 'Informe uma quantidade maior que zero';
  END IF;

  PERFORM 1 FROM public.estoque_localizacoes
    WHERE id IN (p_origem, p_destino) AND estabelecimento_id = v_est
    ORDER BY id
    FOR UPDATE;

  SELECT * INTO v_origem FROM public.estoque_localizacoes
    WHERE id = p_origem AND estabelecimento_id = v_est;
  SELECT * INTO v_destino FROM public.estoque_localizacoes
    WHERE id = p_destino AND estabelecimento_id = v_est;
  IF v_origem.id IS NULL OR v_destino.id IS NULL THEN
    RAISE EXCEPTION 'Origem ou destino não encontrado';
  END IF;

  FOR v_origem IN
    SELECT * FROM public.estoque_produto_localizacoes
    WHERE localizacao_id = p_origem
      AND estabelecimento_id = v_est
      AND (p_produto IS NULL OR produto_id = p_produto)
    ORDER BY id
    FOR UPDATE
  LOOP
    SELECT * INTO v_destino_produto FROM public.estoque_produto_localizacoes
      WHERE localizacao_id = p_destino
        AND estabelecimento_id = v_est
        AND produto_id = v_origem.produto_id
      FOR UPDATE;

    -- Vínculos antigos sem quantidade: só podem ser movidos inteiros e sem juntar.
    IF v_origem.quantidade IS NULL OR v_origem.quantidade <= 0 THEN
      IF p_quantidade IS NOT NULL THEN
        RAISE EXCEPTION 'O produto % não tem quantidade registrada na origem; mova-o inteiro', v_origem.produto_id;
      END IF;
      IF v_destino_produto.id IS NOT NULL THEN
        RAISE EXCEPTION 'O destino já tem o produto %; informe a quantidade antes de juntar', v_origem.produto_id;
      END IF;
      UPDATE public.estoque_produto_localizacoes
        SET localizacao_id = p_destino
        WHERE id = v_origem.id;
      v_movidos := v_movidos + 1;
      CONTINUE;
    END IF;

    v_quantidade := CASE WHEN p_produto IS NULL THEN v_origem.quantidade ELSE p_quantidade END;
    IF v_quantidade IS NULL OR v_quantidade <= 0 OR v_quantidade > v_origem.quantidade THEN
      RAISE EXCEPTION 'A quantidade deve ser maior que zero e no máximo %', v_origem.quantidade;
    END IF;

    IF v_destino_produto.id IS NOT NULL THEN
      IF v_destino_produto.quantidade IS NULL THEN
        RAISE EXCEPTION 'Informe a quantidade atual no destino antes de somar o produto %', v_origem.produto_id;
      END IF;
      UPDATE public.estoque_produto_localizacoes
        SET quantidade = v_destino_produto.quantidade + v_quantidade
        WHERE id = v_destino_produto.id;
      IF v_quantidade = v_origem.quantidade THEN
        DELETE FROM public.estoque_produto_localizacoes WHERE id = v_origem.id;
      ELSE
        UPDATE public.estoque_produto_localizacoes
          SET quantidade = v_origem.quantidade - v_quantidade
          WHERE id = v_origem.id;
      END IF;
    ELSIF v_quantidade = v_origem.quantidade THEN
      UPDATE public.estoque_produto_localizacoes
        SET localizacao_id = p_destino
        WHERE id = v_origem.id;
    ELSE
      UPDATE public.estoque_produto_localizacoes
        SET quantidade = v_origem.quantidade - v_quantidade
        WHERE id = v_origem.id;
      INSERT INTO public.estoque_produto_localizacoes
        (estabelecimento_id, localizacao_id, produto_id, quantidade)
        VALUES (v_est, p_destino, v_origem.produto_id, v_quantidade);
    END IF;
    v_movidos := v_movidos + 1;
  END LOOP;

  IF v_movidos = 0 THEN
    RAISE EXCEPTION 'Nenhum produto encontrado na origem para mover';
  END IF;
  RETURN v_movidos;
END;
$function$;