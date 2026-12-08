CREATE OR REPLACE FUNCTION public.estoque_proteger_estrutura_ocupada()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_setor uuid; v_ocupado record; v_chave text; v_gerais boolean;
BEGIN
  IF TG_TABLE_NAME = 'estoque_setores' THEN
    v_setor := OLD.id;
    IF TG_OP = 'UPDATE' THEN
      v_gerais := ROW(OLD.layout,OLD.tipo_armazenagem,OLD.posicoes,OLD.niveis,OLD.largura_modulo_cm,OLD.profundidade_modulo_cm,OLD.altura_util_cm)
        IS DISTINCT FROM ROW(NEW.layout,NEW.tipo_armazenagem,NEW.posicoes,NEW.niveis,NEW.largura_modulo_cm,NEW.profundidade_modulo_cm,NEW.altura_util_cm)
        OR NEW.ruas < OLD.ruas OR NEW.modulos < OLD.modulos;
    END IF;
    FOR v_ocupado IN SELECT DISTINCT l.rua,l.modulo,l.posicao,l.temporaria FROM public.estoque_localizacoes l
      JOIN public.estoque_produto_localizacoes p ON p.localizacao_id=l.id WHERE l.setor_id=v_setor
    LOOP
      IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Elemento bloqueado: mova ou retire os produtos alocados antes de excluir.'; END IF;
      IF (COALESCE(v_ocupado.temporaria,false) AND v_ocupado.posicao>=1001) OR (NOT COALESCE(v_ocupado.temporaria,false) AND v_ocupado.posicao>=2001) THEN
        v_chave := 'chao:'||v_ocupado.posicao;
        IF (OLD.planta_modulos->v_chave) IS NOT NULL AND (OLD.planta_modulos->v_chave) IS DISTINCT FROM (NEW.planta_modulos->v_chave) THEN
          RAISE EXCEPTION 'Elemento bloqueado: mova ou retire os produtos alocados antes de modificar.';
        END IF;
      ELSE
        v_chave := v_ocupado.rua||':'||v_ocupado.modulo;
        IF v_gerais THEN RAISE EXCEPTION 'Medidas e divisórias bloqueadas: mova ou retire os produtos alocados antes de modificar.'; END IF;
        IF OLD.tipo_armazenagem = 'chao' THEN
          IF (OLD.planta_modulos->v_chave) IS NOT NULL AND (OLD.planta_modulos->v_chave) IS DISTINCT FROM (NEW.planta_modulos->v_chave) THEN
            RAISE EXCEPTION 'Elemento bloqueado: mova ou retire os produtos alocados antes de modificar.';
          END IF;
        ELSIF COALESCE((OLD.planta_modulos->v_chave) - ARRAY['x','z','angulo'], '{}'::jsonb)
          IS DISTINCT FROM COALESCE((NEW.planta_modulos->v_chave) - ARRAY['x','z','angulo'], '{}'::jsonb) THEN
          RAISE EXCEPTION 'Estrutura bloqueada: somente a posição do porta-paletes ocupado pode mudar.';
        END IF;
      END IF;
    END LOOP;
  ELSIF TG_TABLE_NAME = 'estoque_longarinas_config' THEN
    IF TG_OP <> 'INSERT' THEN
      PERFORM 1 FROM public.estoque_setores WHERE id=OLD.setor_id FOR UPDATE;
      IF EXISTS (SELECT 1 FROM public.estoque_localizacoes l JOIN public.estoque_produto_localizacoes p ON p.localizacao_id=l.id
        WHERE l.setor_id=OLD.setor_id AND l.rua=OLD.rua AND l.modulo=OLD.modulo AND NOT ((COALESCE(l.temporaria,false) AND l.posicao>=1001) OR (NOT COALESCE(l.temporaria,false) AND l.posicao>=2001))) THEN
        RAISE EXCEPTION 'Porta-paletes ocupado: mova ou retire os produtos antes de alterar as longarinas.';
      END IF;
    END IF;
    IF TG_OP <> 'DELETE' THEN
      PERFORM 1 FROM public.estoque_setores WHERE id=NEW.setor_id FOR UPDATE;
      IF EXISTS (SELECT 1 FROM public.estoque_localizacoes l JOIN public.estoque_produto_localizacoes p ON p.localizacao_id=l.id
        WHERE l.setor_id=NEW.setor_id AND l.rua=NEW.rua AND l.modulo=NEW.modulo AND NOT ((COALESCE(l.temporaria,false) AND l.posicao>=1001) OR (NOT COALESCE(l.temporaria,false) AND l.posicao>=2001))) THEN
        RAISE EXCEPTION 'Porta-paletes ocupado: mova ou retire os produtos antes de alterar as longarinas.';
      END IF;
    END IF;
  ELSE
    PERFORM 1 FROM public.estoque_setores WHERE id=OLD.setor_id FOR UPDATE;
    IF EXISTS (SELECT 1 FROM public.estoque_produto_localizacoes WHERE localizacao_id=OLD.id) THEN
      RAISE EXCEPTION 'Endereço ocupado: mova ou retire os produtos antes de modificar ou excluir.';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $function$;