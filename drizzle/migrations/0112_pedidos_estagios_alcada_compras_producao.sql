ALTER TABLE public.orcamentos
  ADD COLUMN IF NOT EXISTS ordem_compra_cliente text,
  ADD COLUMN IF NOT EXISTS data_entrega_cliente date,
  ADD COLUMN IF NOT EXISTS pendencias_aprovacao jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS aprovado_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS aprovado_em timestamptz,
  ADD COLUMN IF NOT EXISTS observacao_aprovacao text;

ALTER TABLE public.orcamentos DROP CONSTRAINT IF EXISTS orcamentos_etapa_check;
ALTER TABLE public.orcamentos ADD CONSTRAINT orcamentos_etapa_check CHECK (etapa = ANY (ARRAY['orcamento','negociacao','aprovacao_gerencia','aguardando_aprovacao','pedido','a_faturar','finalizado','perdido']));

CREATE INDEX IF NOT EXISTS orcamentos_estab_etapa_idx ON public.orcamentos (estabelecimento_id, etapa, created_at DESC);
CREATE INDEX IF NOT EXISTS orcamentos_aprovado_por_idx ON public.orcamentos (aprovado_por);

ALTER TABLE public.usuarios ADD COLUMN IF NOT EXISTS desconto_maximo_percentual numeric NOT NULL DEFAULT 0
  CONSTRAINT usuarios_desconto_maximo_check CHECK (desconto_maximo_percentual >= 0 AND desconto_maximo_percentual <= 100);
ALTER TABLE public.empresas ADD COLUMN IF NOT EXISTS limite_credito numeric
  CONSTRAINT empresas_limite_credito_check CHECK (limite_credito IS NULL OR limite_credito >= 0);
ALTER TABLE public.fiscal_titulos ADD COLUMN IF NOT EXISTS recebido_em date;
CREATE INDEX IF NOT EXISTS fiscal_titulos_empresa_aberto_idx ON public.fiscal_titulos (empresa_id, vencimento) WHERE recebido_em IS NULL;

-- Quem pode aprovar pedidos e alterar alçada/limite
CREATE OR REPLACE FUNCTION public.pedido_usuario_aprovador()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.role() IS NULL OR auth.role() = 'service_role'
    OR public.auth_usuario_tem_papel('admin'::public.app_role)
    OR public.auth_usuario_tem_papel('gestor'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.administradores a WHERE a.id = auth.uid());
$$;
REVOKE EXECUTE ON FUNCTION public.pedido_usuario_aprovador() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.pedido_usuario_aprovador() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.proteger_alcada_e_credito()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.pedido_usuario_aprovador() THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'usuarios' THEN
    IF TG_OP = 'INSERT' THEN NEW.desconto_maximo_percentual := 0;
    ELSE NEW.desconto_maximo_percentual := OLD.desconto_maximo_percentual; END IF;
  ELSIF TG_TABLE_NAME = 'empresas' THEN
    IF TG_OP = 'INSERT' THEN NEW.limite_credito := NULL;
    ELSE NEW.limite_credito := OLD.limite_credito; END IF;
  ELSIF TG_TABLE_NAME = 'fiscal_titulos' THEN
    IF TG_OP = 'INSERT' THEN NEW.recebido_em := NULL;
    ELSE NEW.recebido_em := OLD.recebido_em; END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.proteger_alcada_e_credito() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS proteger_alcada_usuarios ON public.usuarios;
CREATE TRIGGER proteger_alcada_usuarios BEFORE INSERT OR UPDATE ON public.usuarios FOR EACH ROW EXECUTE FUNCTION public.proteger_alcada_e_credito();
DROP TRIGGER IF EXISTS proteger_limite_credito_empresas ON public.empresas;
CREATE TRIGGER proteger_limite_credito_empresas BEFORE INSERT OR UPDATE ON public.empresas FOR EACH ROW EXECUTE FUNCTION public.proteger_alcada_e_credito();
DROP TRIGGER IF EXISTS proteger_recebimento_titulos ON public.fiscal_titulos;
CREATE TRIGGER proteger_recebimento_titulos BEFORE INSERT OR UPDATE ON public.fiscal_titulos FOR EACH ROW EXECUTE FUNCTION public.proteger_alcada_e_credito();

-- Pendências conferidas no servidor (comercial e financeiro)
CREATE OR REPLACE FUNCTION public.orcamento_pendencias_servidor(p_orcamento uuid, p_empresa uuid, p_valor numeric, p_usuario uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_max numeric; v_itens int; v_vencido numeric; v_aberto numeric; v_limite numeric; v_situacao text; r jsonb := '[]'::jsonb;
BEGIN
  SELECT desconto_maximo_percentual INTO v_max FROM public.usuarios WHERE id = p_usuario;
  v_max := coalesce(v_max, 0);
  SELECT count(*) INTO v_itens FROM public.orcamento_itens i
   WHERE i.orcamento_id = p_orcamento AND coalesce(i.preco_original, 0) > 0
     AND i.preco_unitario < round(i.preco_original * (1 - v_max / 100), 2) - 0.004;
  IF v_itens > 0 THEN
    r := r || jsonb_build_array(jsonb_build_object('tipo', 'preco_abaixo_alcada', 'detalhe',
      v_itens || ' item(ns) com desconto acima de ' || replace(trim(trailing '.' from trim(trailing '0' from v_max::text)), '.', ',') || '%'));
  END IF;
  IF p_empresa IS NOT NULL THEN
    SELECT coalesce(sum(valor) FILTER (WHERE vencimento < current_date), 0), coalesce(sum(valor), 0)
      INTO v_vencido, v_aberto
      FROM public.fiscal_titulos
     WHERE empresa_id = p_empresa AND tipo = 'receber' AND situacao <> 'cancelado' AND recebido_em IS NULL;
    SELECT limite_credito, situacao_credito INTO v_limite, v_situacao FROM public.empresas WHERE id = p_empresa;
    IF v_vencido > 0 THEN
      r := r || jsonb_build_array(jsonb_build_object('tipo', 'titulos_vencidos', 'detalhe', 'Títulos vencidos em aberto', 'valor', v_vencido));
    END IF;
    IF v_situacao = 'bloqueado' THEN
      r := r || jsonb_build_array(jsonb_build_object('tipo', 'credito_bloqueado', 'detalhe', 'Cliente bloqueado no financeiro'));
    END IF;
    IF v_limite IS NULL THEN
      r := r || jsonb_build_array(jsonb_build_object('tipo', 'sem_limite', 'detalhe', 'Cliente sem limite de crédito informado'));
    ELSIF v_aberto + coalesce(p_valor, 0) > v_limite THEN
      r := r || jsonb_build_array(jsonb_build_object('tipo', 'limite_excedido', 'detalhe', 'Em aberto mais este pedido passam do limite',
        'valor', v_aberto + coalesce(p_valor, 0), 'limite', v_limite));
    END IF;
  END IF;
  RETURN r;
END $$;
REVOKE EXECUTE ON FUNCTION public.orcamento_pendencias_servidor(uuid, uuid, numeric, uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.orcamento_controlar_estagio()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_fechados text[] := ARRAY['pedido','a_faturar','finalizado'];
  v_privilegiado boolean := auth.role() IS NULL OR auth.role() = 'service_role';
  v_usr uuid; v_pend jsonb; v_frete jsonb := '[]'::jsonb; v_base jsonb;
BEGIN
  IF v_privilegiado THEN RETURN NEW; END IF;
  SELECT id INTO v_usr FROM public.usuarios WHERE auth_user_id = auth.uid() LIMIT 1;

  IF TG_OP = 'INSERT' THEN
    IF NEW.etapa = ANY (v_fechados) OR NEW.etapa = 'aguardando_aprovacao' THEN NEW.etapa := 'orcamento'; END IF;
    NEW.pendencias_aprovacao := '[]'::jsonb; NEW.aprovado_por := NULL; NEW.aprovado_em := NULL;
    RETURN NEW;
  END IF;

  IF NEW.etapa IS NOT DISTINCT FROM OLD.etapa THEN
    NEW.pendencias_aprovacao := OLD.pendencias_aprovacao; NEW.aprovado_por := OLD.aprovado_por; NEW.aprovado_em := OLD.aprovado_em;
    RETURN NEW;
  END IF;

  -- Aprovação: sai de "aguardando aprovação" para pedido em diante
  IF OLD.etapa = 'aguardando_aprovacao' AND NEW.etapa = ANY (v_fechados) THEN
    IF NOT public.pedido_usuario_aprovador() THEN
      RAISE EXCEPTION 'Somente administrador ou gestor pode aprovar o pedido';
    END IF;
    NEW.pendencias_aprovacao := OLD.pendencias_aprovacao; NEW.aprovado_por := v_usr; NEW.aprovado_em := now();
    RETURN NEW;
  END IF;

  -- Entre estágios já liberados (pedido, a faturar, finalizado)
  IF OLD.etapa = ANY (v_fechados) AND NEW.etapa = ANY (v_fechados) THEN
    NEW.pendencias_aprovacao := OLD.pendencias_aprovacao; NEW.aprovado_por := OLD.aprovado_por; NEW.aprovado_em := OLD.aprovado_em;
    RETURN NEW;
  END IF;

  -- Virar pedido (ou pedir aprovação): confere as regras
  IF NEW.etapa = ANY (v_fechados) OR NEW.etapa = 'aguardando_aprovacao' THEN
    v_base := CASE WHEN OLD.etapa = ANY (v_fechados) THEN OLD.pendencias_aprovacao ELSE NEW.pendencias_aprovacao END;
    IF jsonb_typeof(v_base) = 'array' THEN
      SELECT coalesce(jsonb_agg(jsonb_build_object('tipo', 'frete_nao_coberto', 'detalhe', left(coalesce(e->>'detalhe', 'Frete CIF não coberto'), 200))), '[]'::jsonb)
        INTO v_frete FROM jsonb_array_elements(v_base) e WHERE e->>'tipo' = 'frete_nao_coberto';
    END IF;
    v_pend := public.orcamento_pendencias_servidor(NEW.id, NEW.empresa_id, NEW.valor_total, v_usr) || v_frete;
    NEW.aprovado_por := NULL; NEW.aprovado_em := NULL;
    IF jsonb_array_length(v_pend) > 0 THEN
      NEW.etapa := 'aguardando_aprovacao'; NEW.pendencias_aprovacao := v_pend;
    ELSE
      NEW.pendencias_aprovacao := '[]'::jsonb;
      IF NEW.etapa = 'aguardando_aprovacao' THEN NEW.etapa := 'pedido'; END IF;
    END IF;
    RETURN NEW;
  END IF;

  -- Voltar para orçamento/negociação/perdido
  IF OLD.etapa IN ('a_faturar','finalizado') AND NOT public.pedido_usuario_aprovador() THEN
    RAISE EXCEPTION 'Somente administrador ou gestor pode reabrir um pedido liberado para faturamento';
  END IF;
  NEW.pendencias_aprovacao := '[]'::jsonb; NEW.aprovado_por := NULL; NEW.aprovado_em := NULL;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.orcamento_controlar_estagio() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS a_orcamento_controlar_estagio ON public.orcamentos;
CREATE TRIGGER a_orcamento_controlar_estagio BEFORE INSERT OR UPDATE ON public.orcamentos FOR EACH ROW EXECUTE FUNCTION public.orcamento_controlar_estagio();

-- Itens alterados depois de virar pedido voltam a ser conferidos
CREATE OR REPLACE FUNCTION public.orcamento_itens_reconferir_pedido()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  IF auth.role() IS NULL OR auth.role() = 'service_role' THEN RETURN NULL; END IF;
  v_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.orcamento_id ELSE NEW.orcamento_id END;
  UPDATE public.orcamentos SET etapa = 'aguardando_aprovacao' WHERE id = v_id AND etapa = 'pedido';
  RETURN NULL;
END $$;
REVOKE EXECUTE ON FUNCTION public.orcamento_itens_reconferir_pedido() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS orcamento_itens_reconferir_pedido ON public.orcamento_itens;
CREATE TRIGGER orcamento_itens_reconferir_pedido AFTER INSERT OR DELETE OR UPDATE OF quantidade, preco_unitario, preco_original ON public.orcamento_itens
  FOR EACH ROW EXECUTE FUNCTION public.orcamento_itens_reconferir_pedido();

-- Fechamento do pedido na jornada: conta quando vira pedido (ou vai direto a faturar/finalizado)
CREATE OR REPLACE FUNCTION public.jornada_fechamento_pedido()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_uid uuid;
BEGIN
 IF NEW.etapa IN ('pedido','a_faturar','finalizado') AND coalesce(OLD.etapa,'') NOT IN ('pedido','a_faturar','finalizado') THEN
 SELECT id INTO v_uid FROM public.usuarios WHERE auth_user_id=auth.uid() AND estabelecimento_id=NEW.estabelecimento_id LIMIT 1;
 IF v_uid IS NOT NULL THEN INSERT INTO public.orcamento_historico(orcamento_id,usuario_id,tipo_usuario,acao,dados_anteriores,dados_novos) VALUES(NEW.id,v_uid,'vendedor','jornada_fechamento',jsonb_build_object('etapa',OLD.etapa),jsonb_build_object('etapa',NEW.etapa,'valor_total',NEW.valor_total)); END IF;
 END IF; RETURN NEW;
END $function$;

-- Pedidos de compra
CREATE TABLE public.compras_pedidos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE,
  numero bigint GENERATED BY DEFAULT AS IDENTITY,
  fornecedor_id uuid REFERENCES public.empresas(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto','recebido','cancelado')),
  observacoes text,
  usuario_id uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX compras_pedidos_estab_idx ON public.compras_pedidos (estabelecimento_id, created_at DESC);
CREATE INDEX compras_pedidos_fornecedor_idx ON public.compras_pedidos (fornecedor_id);
CREATE INDEX compras_pedidos_usuario_idx ON public.compras_pedidos (usuario_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.compras_pedidos TO authenticated;
GRANT ALL ON public.compras_pedidos TO service_role;
ALTER TABLE public.compras_pedidos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Internos gerenciam pedidos de compra" ON public.compras_pedidos FOR ALL TO authenticated
  USING ((select public.is_usuario_interno((select auth.uid()))) AND estabelecimento_id = (select public.get_auth_user_estabelecimento_id()))
  WITH CHECK ((select public.is_usuario_interno((select auth.uid()))) AND estabelecimento_id = (select public.get_auth_user_estabelecimento_id()));

CREATE TABLE public.compras_pedido_itens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id uuid NOT NULL REFERENCES public.compras_pedidos(id) ON DELETE CASCADE,
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE,
  produto_id uuid NOT NULL REFERENCES public.produtos(id) ON DELETE RESTRICT,
  quantidade numeric NOT NULL CHECK (quantidade > 0),
  quantidade_recebida numeric NOT NULL DEFAULT 0 CHECK (quantidade_recebida >= 0),
  data_prevista date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX compras_pedido_itens_pedido_idx ON public.compras_pedido_itens (pedido_id);
CREATE INDEX compras_pedido_itens_estab_idx ON public.compras_pedido_itens (estabelecimento_id);
CREATE INDEX compras_pedido_itens_produto_idx ON public.compras_pedido_itens (produto_id, data_prevista);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.compras_pedido_itens TO authenticated;
GRANT ALL ON public.compras_pedido_itens TO service_role;
ALTER TABLE public.compras_pedido_itens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Internos gerenciam itens de pedidos de compra" ON public.compras_pedido_itens FOR ALL TO authenticated
  USING ((select public.is_usuario_interno((select auth.uid()))) AND estabelecimento_id = (select public.get_auth_user_estabelecimento_id()))
  WITH CHECK ((select public.is_usuario_interno((select auth.uid()))) AND estabelecimento_id = (select public.get_auth_user_estabelecimento_id()));

-- Ordens de produção
CREATE TABLE public.producao_ordens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE,
  numero bigint GENERATED BY DEFAULT AS IDENTITY,
  produto_id uuid NOT NULL REFERENCES public.produtos(id) ON DELETE RESTRICT,
  quantidade numeric NOT NULL CHECK (quantidade > 0),
  data_prevista date NOT NULL,
  status text NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta','em_producao','concluida','cancelada')),
  orcamento_id uuid REFERENCES public.orcamentos(id) ON DELETE SET NULL,
  observacoes text,
  usuario_id uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX producao_ordens_estab_idx ON public.producao_ordens (estabelecimento_id, created_at DESC);
CREATE INDEX producao_ordens_produto_idx ON public.producao_ordens (produto_id, data_prevista);
CREATE INDEX producao_ordens_orcamento_idx ON public.producao_ordens (orcamento_id);
CREATE INDEX producao_ordens_usuario_idx ON public.producao_ordens (usuario_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.producao_ordens TO authenticated;
GRANT ALL ON public.producao_ordens TO service_role;
ALTER TABLE public.producao_ordens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Internos gerenciam ordens de producao" ON public.producao_ordens FOR ALL TO authenticated
  USING ((select public.is_usuario_interno((select auth.uid()))) AND estabelecimento_id = (select public.get_auth_user_estabelecimento_id()))
  WITH CHECK ((select public.is_usuario_interno((select auth.uid()))) AND estabelecimento_id = (select public.get_auth_user_estabelecimento_id()));

CREATE TRIGGER update_compras_pedidos_updated_at BEFORE UPDATE ON public.compras_pedidos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_producao_ordens_updated_at BEFORE UPDATE ON public.producao_ordens FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();