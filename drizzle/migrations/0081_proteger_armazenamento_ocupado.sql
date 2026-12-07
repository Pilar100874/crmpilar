CREATE OR REPLACE FUNCTION public.estoque_proteger_estrutura_ocupada()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_setor uuid; v_ocupado record; v_chave text; v_gerais boolean;
BEGIN
  IF TG_TABLE_NAME = 'estoque_setores' THEN
    v_setor := OLD.id;
    IF TG_OP = 'UPDATE' THEN
      v_gerais := ROW(OLD.layout,OLD.tipo_armazenagem,OLD.ruas,OLD.modulos,OLD.niveis,OLD.posicoes,OLD.largura_modulo_cm,OLD.profundidade_modulo_cm,OLD.altura_util_cm)
        IS DISTINCT FROM ROW(NEW.layout,NEW.tipo_armazenagem,NEW.ruas,NEW.modulos,NEW.niveis,NEW.posicoes,NEW.largura_modulo_cm,NEW.profundidade_modulo_cm,NEW.altura_util_cm);
    END IF;
    FOR v_ocupado IN SELECT DISTINCT l.rua,l.modulo,l.posicao,l.temporaria FROM public.estoque_localizacoes l
      JOIN public.estoque_produto_localizacoes p ON p.localizacao_id=l.id WHERE l.setor_id=v_setor
    LOOP
      IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Elemento bloqueado: mova ou retire os produtos alocados antes de excluir.'; END IF;
      IF (COALESCE(v_ocupado.temporaria,false) AND v_ocupado.posicao>=1001) OR (NOT COALESCE(v_ocupado.temporaria,false) AND v_ocupado.posicao>=2001) THEN
        v_chave := 'chao:'||v_ocupado.posicao;
      ELSE
        v_chave := v_ocupado.rua||':'||v_ocupado.modulo;
        IF v_gerais THEN RAISE EXCEPTION 'Medidas e distribuição bloqueadas: mova ou retire os produtos alocados antes de modificar.'; END IF;
      END IF;
      IF (OLD.planta_modulos->v_chave) IS DISTINCT FROM (NEW.planta_modulos->v_chave) THEN
        RAISE EXCEPTION 'Elemento bloqueado: mova ou retire os produtos alocados antes de modificar.';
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
END $$;
REVOKE ALL ON FUNCTION public.estoque_proteger_estrutura_ocupada() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER estoque_setor_proteger_ocupados BEFORE UPDATE OR DELETE ON public.estoque_setores FOR EACH ROW EXECUTE FUNCTION public.estoque_proteger_estrutura_ocupada();
CREATE TRIGGER estoque_longarina_proteger_ocupados BEFORE INSERT OR UPDATE OR DELETE ON public.estoque_longarinas_config FOR EACH ROW EXECUTE FUNCTION public.estoque_proteger_estrutura_ocupada();
CREATE TRIGGER estoque_endereco_proteger_ocupados BEFORE UPDATE OR DELETE ON public.estoque_localizacoes FOR EACH ROW EXECUTE FUNCTION public.estoque_proteger_estrutura_ocupada();
CREATE OR REPLACE FUNCTION public.estoque_serializar_alocacao_estrutura()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_antigo uuid; v_novo uuid;
BEGIN
  IF TG_OP <> 'INSERT' THEN SELECT setor_id INTO v_antigo FROM public.estoque_localizacoes WHERE id=OLD.localizacao_id; END IF;
  IF TG_OP <> 'DELETE' THEN SELECT setor_id INTO v_novo FROM public.estoque_localizacoes WHERE id=NEW.localizacao_id; END IF;
  PERFORM 1 FROM public.estoque_setores WHERE id IN (v_antigo,v_novo) ORDER BY id FOR UPDATE;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.estoque_serializar_alocacao_estrutura() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER estoque_alocacao_serializar BEFORE INSERT OR UPDATE OR DELETE ON public.estoque_produto_localizacoes FOR EACH ROW EXECUTE FUNCTION public.estoque_serializar_alocacao_estrutura();