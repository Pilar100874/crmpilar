ALTER TABLE public.estoque_localizacoes
  ADD COLUMN temporaria boolean NOT NULL DEFAULT false;

ALTER TABLE public.estoque_localizacoes
  ADD CONSTRAINT estoque_localizacoes_temporaria_ck
  CHECK ((NOT temporaria) OR (rua = 1 AND modulo = 1 AND nivel = 1 AND posicao > 1000));

CREATE INDEX estoque_localizacoes_chao_idx
  ON public.estoque_localizacoes(setor_id, posicao)
  WHERE temporaria;

COMMENT ON COLUMN public.estoque_localizacoes.temporaria IS 'Vaga temporária no chão para realocação; códigos exibidos como CHÃO · Tnn e não pertencem aos porta-paletes.';

CREATE FUNCTION public.estoque_criar_chao_temporario(p_setor uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_est uuid;
  v_posicao integer;
  v_id uuid;
BEGIN
  v_est := public.get_auth_user_estabelecimento_id();
  IF v_est IS NULL OR public.get_current_usuario_id_safe() IS NULL OR NOT public.is_usuario_interno(auth.uid()) THEN
    RAISE EXCEPTION 'Usuário interno não identificado';
  END IF;

  PERFORM 1 FROM public.estoque_setores
    WHERE id = p_setor AND estabelecimento_id = v_est
    FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Setor não encontrado';
  END IF;

  SELECT COALESCE(MAX(posicao), 1000) + 1 INTO v_posicao
    FROM public.estoque_localizacoes
    WHERE setor_id = p_setor AND temporaria;
  IF v_posicao > 1050 THEN
    RAISE EXCEPTION 'Limite de 50 vagas temporárias por setor atingido';
  END IF;

  INSERT INTO public.estoque_localizacoes
    (estabelecimento_id, setor_id, rua, modulo, nivel, posicao, temporaria)
    VALUES (v_est, p_setor, 1, 1, 1, v_posicao, true)
    RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE FUNCTION public.estoque_mover_produtos(
  p_origem uuid,
  p_destino uuid,
  p_produto uuid DEFAULT NULL,
  p_quantidade numeric DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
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
  IF p_produto IS NOT NULL AND (p_quantidade IS NULL OR p_quantidade <= 0) THEN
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
    v_quantidade := CASE WHEN p_produto IS NULL THEN v_origem.quantidade ELSE p_quantidade END;
    IF v_origem.quantidade IS NULL OR v_origem.quantidade <= 0 THEN
      RAISE EXCEPTION 'Informe uma quantidade maior que zero na origem antes de mover o produto %', v_origem.produto_id;
    END IF;
    IF v_quantidade IS NULL OR v_quantidade <= 0 OR v_quantidade > v_origem.quantidade THEN
      RAISE EXCEPTION 'A quantidade deve ser maior que zero e no máximo %', v_origem.quantidade;
    END IF;

    SELECT * INTO v_destino_produto FROM public.estoque_produto_localizacoes
      WHERE localizacao_id = p_destino
        AND estabelecimento_id = v_est
        AND produto_id = v_origem.produto_id
      FOR UPDATE;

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
$$;

REVOKE ALL ON FUNCTION public.estoque_criar_chao_temporario(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estoque_criar_chao_temporario(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.estoque_mover_produtos(uuid, uuid, uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estoque_mover_produtos(uuid, uuid, uuid, numeric) TO authenticated, service_role;