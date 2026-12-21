
-- ============ Ordens ============
ALTER TABLE public.producao_ordens
  ADD COLUMN motivo text,
  ADD COLUMN motivo_detalhe text,
  ADD COLUMN unidade_id uuid REFERENCES public.unidades(id) ON DELETE SET NULL,
  ADD COLUMN reposicao_unidade_id uuid REFERENCES public.unidades(id) ON DELETE SET NULL,
  ADD COLUMN data_necessaria date,
  ADD COLUMN sequencia integer NOT NULL DEFAULT 0,
  ADD COLUMN maquina_id uuid REFERENCES public.producao_maquinas(id) ON DELETE SET NULL,
  ADD COLUMN agrupamento_id uuid,
  ADD COLUMN quantidade_produzida numeric NOT NULL DEFAULT 0,
  ADD COLUMN quantidade_perda numeric NOT NULL DEFAULT 0;

UPDATE public.producao_ordens
   SET motivo = CASE WHEN orcamento_id IS NULL THEN 'uso_interno' ELSE 'pedido_cliente' END,
       data_necessaria = data_prevista,
       sequencia = numero;

ALTER TABLE public.producao_ordens
  ADD CONSTRAINT producao_ordens_motivo_check CHECK (motivo IN ('pedido_cliente','reposicao_estoque','amostra','uso_interno'));

CREATE INDEX producao_ordens_fila_idx ON public.producao_ordens (estabelecimento_id, status, sequencia);
CREATE INDEX producao_ordens_maquina_idx ON public.producao_ordens (maquina_id);
CREATE INDEX producao_ordens_unidade_idx ON public.producao_ordens (unidade_id);
CREATE INDEX producao_ordens_reposicao_unidade_idx ON public.producao_ordens (reposicao_unidade_id);

ALTER TABLE public.producao_maquinas
  ADD COLUMN limpeza_minutos integer NOT NULL DEFAULT 0 CHECK (limpeza_minutos >= 0),
  ADD COLUMN limpeza_quando text NOT NULL DEFAULT 'fim_ordem' CHECK (limpeza_quando IN ('fim_ordem','troca_produto','fim_dia'));

-- ============ Configuração ============
CREATE TABLE public.producao_config (
  estabelecimento_id uuid PRIMARY KEY REFERENCES public.estabelecimentos(id) ON DELETE CASCADE DEFAULT public.get_auth_user_estabelecimento_id(),
  piloto_automatico boolean NOT NULL DEFAULT false,
  hora_inicio time NOT NULL DEFAULT '07:00',
  hora_fim time NOT NULL DEFAULT '17:00',
  intervalo_minutos integer NOT NULL DEFAULT 60 CHECK (intervalo_minutos >= 0),
  dias_semana integer[] NOT NULL DEFAULT '{1,2,3,4,5}',
  antecedencia_materia_horas integer NOT NULL DEFAULT 24 CHECK (antecedencia_materia_horas >= 0),
  max_hora_extra_dia_minutos integer NOT NULL DEFAULT 120 CHECK (max_hora_extra_dia_minutos >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (hora_fim > hora_inicio)
);

-- ============ Ocorrências ============
CREATE TABLE public.producao_paradas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE DEFAULT public.get_auth_user_estabelecimento_id(),
  maquina_id uuid NOT NULL REFERENCES public.producao_maquinas(id) ON DELETE CASCADE,
  motivo text NOT NULL CHECK (motivo IN ('defeito','manutencao','falta_energia','falta_material','falta_operador','regulagem','outro')),
  descricao text,
  inicio timestamptz NOT NULL DEFAULT now(),
  previsao_retorno timestamptz,
  fim timestamptz,
  registrado_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL DEFAULT public.get_current_usuario_id_safe(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (fim IS NULL OR fim >= inicio)
);
CREATE INDEX producao_paradas_maquina_idx ON public.producao_paradas (maquina_id, inicio DESC);
CREATE INDEX producao_paradas_empresa_idx ON public.producao_paradas (estabelecimento_id, inicio DESC);

CREATE TABLE public.producao_faltas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE DEFAULT public.get_auth_user_estabelecimento_id(),
  funcionario_id uuid NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  data date NOT NULL DEFAULT CURRENT_DATE,
  motivo text,
  registrado_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL DEFAULT public.get_current_usuario_id_safe(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (funcionario_id, data)
);
CREATE INDEX producao_faltas_empresa_idx ON public.producao_faltas (estabelecimento_id, data DESC);

CREATE TABLE public.producao_horas_extras (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE DEFAULT public.get_auth_user_estabelecimento_id(),
  maquina_id uuid REFERENCES public.producao_maquinas(id) ON DELETE CASCADE,
  data date NOT NULL,
  minutos integer NOT NULL CHECK (minutos > 0 AND minutos <= 960),
  observacao text,
  registrado_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL DEFAULT public.get_current_usuario_id_safe(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX producao_horas_extras_empresa_idx ON public.producao_horas_extras (estabelecimento_id, data);
CREATE INDEX producao_horas_extras_maquina_idx ON public.producao_horas_extras (maquina_id);

-- ============ Apontamentos ============
CREATE TABLE public.producao_apontamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE DEFAULT public.get_auth_user_estabelecimento_id(),
  ordem_id uuid NOT NULL REFERENCES public.producao_ordens(id) ON DELETE CASCADE,
  maquina_id uuid NOT NULL REFERENCES public.producao_maquinas(id) ON DELETE RESTRICT,
  data date NOT NULL DEFAULT CURRENT_DATE,
  quantidade_boa numeric NOT NULL DEFAULT 0 CHECK (quantidade_boa >= 0),
  quantidade_perda numeric NOT NULL DEFAULT 0 CHECK (quantidade_perda >= 0),
  motivo_perda text,
  minutos_trabalhados integer CHECK (minutos_trabalhados > 0),
  meta_quantidade numeric CHECK (meta_quantidade >= 0),
  operadores uuid[] NOT NULL DEFAULT '{}',
  observacoes text,
  registrado_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL DEFAULT public.get_current_usuario_id_safe(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (quantidade_boa + quantidade_perda > 0),
  CHECK (quantidade_perda = 0 OR coalesce(btrim(motivo_perda), '') <> '')
);
CREATE INDEX producao_apontamentos_ordem_idx ON public.producao_apontamentos (ordem_id);
CREATE INDEX producao_apontamentos_maquina_idx ON public.producao_apontamentos (maquina_id, data DESC);
CREATE INDEX producao_apontamentos_empresa_idx ON public.producao_apontamentos (estabelecimento_id, data DESC);

-- ============ Bobinas em máquina ============
CREATE TABLE public.producao_bobinas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE DEFAULT public.get_auth_user_estabelecimento_id(),
  maquina_id uuid NOT NULL REFERENCES public.producao_maquinas(id) ON DELETE RESTRICT,
  produto_id uuid NOT NULL REFERENCES public.produtos(id) ON DELETE RESTRICT,
  identificacao text,
  peso_inicial numeric NOT NULL CHECK (peso_inicial > 0),
  unidade text NOT NULL,
  colocada_em date NOT NULL DEFAULT CURRENT_DATE,
  retirada_em date,
  sobra_pesada numeric CHECK (sobra_pesada >= 0),
  perda_conciliada numeric,
  origem_bobina_id uuid REFERENCES public.producao_bobinas(id) ON DELETE SET NULL,
  registrado_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL DEFAULT public.get_current_usuario_id_safe(),
  retirado_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX producao_bobinas_maquina_idx ON public.producao_bobinas (maquina_id, retirada_em);
CREATE INDEX producao_bobinas_produto_idx ON public.producao_bobinas (produto_id);
CREATE INDEX producao_bobinas_empresa_idx ON public.producao_bobinas (estabelecimento_id, colocada_em DESC);
CREATE INDEX producao_bobinas_origem_idx ON public.producao_bobinas (origem_bobina_id);

CREATE TABLE public.producao_bobina_usos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE DEFAULT public.get_auth_user_estabelecimento_id(),
  bobina_id uuid NOT NULL REFERENCES public.producao_bobinas(id) ON DELETE CASCADE,
  ordem_id uuid REFERENCES public.producao_ordens(id) ON DELETE SET NULL,
  data date NOT NULL DEFAULT CURRENT_DATE,
  consumo numeric NOT NULL DEFAULT 0 CHECK (consumo >= 0),
  perda numeric NOT NULL DEFAULT 0 CHECK (perda >= 0),
  registrado_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL DEFAULT public.get_current_usuario_id_safe(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (consumo + perda > 0)
);
CREATE INDEX producao_bobina_usos_bobina_idx ON public.producao_bobina_usos (bobina_id, data);
CREATE INDEX producao_bobina_usos_ordem_idx ON public.producao_bobina_usos (ordem_id);
CREATE INDEX producao_bobina_usos_empresa_idx ON public.producao_bobina_usos (estabelecimento_id);

-- ============ Requisições de matéria-prima ============
CREATE TABLE public.producao_requisicoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE DEFAULT public.get_auth_user_estabelecimento_id(),
  ordem_id uuid NOT NULL REFERENCES public.producao_ordens(id) ON DELETE CASCADE,
  maquina_id uuid REFERENCES public.producao_maquinas(id) ON DELETE SET NULL,
  produto_id uuid NOT NULL REFERENCES public.produtos(id) ON DELETE RESTRICT,
  quantidade numeric NOT NULL CHECK (quantidade > 0),
  unidade text NOT NULL,
  necessario_em date NOT NULL,
  local_entrega text NOT NULL,
  status text NOT NULL DEFAULT 'solicitada' CHECK (status IN ('solicitada','entregue','conferida','cancelada')),
  quantidade_conferida numeric CHECK (quantidade_conferida >= 0),
  conferido_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  conferido_em timestamptz,
  solicitado_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL DEFAULT public.get_current_usuario_id_safe(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ordem_id, produto_id)
);
CREATE INDEX producao_requisicoes_empresa_idx ON public.producao_requisicoes (estabelecimento_id, status, necessario_em);
CREATE INDEX producao_requisicoes_maquina_idx ON public.producao_requisicoes (maquina_id);
CREATE INDEX producao_requisicoes_produto_idx ON public.producao_requisicoes (produto_id);

-- ============ Limpezas e decisões ============
CREATE TABLE public.producao_limpezas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE DEFAULT public.get_auth_user_estabelecimento_id(),
  maquina_id uuid NOT NULL REFERENCES public.producao_maquinas(id) ON DELETE CASCADE,
  ordem_id uuid REFERENCES public.producao_ordens(id) ON DELETE SET NULL,
  data date NOT NULL DEFAULT CURRENT_DATE,
  minutos_previstos integer NOT NULL DEFAULT 0 CHECK (minutos_previstos >= 0),
  concluida_em timestamptz NOT NULL DEFAULT now(),
  registrado_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL DEFAULT public.get_current_usuario_id_safe()
);
CREATE INDEX producao_limpezas_maquina_idx ON public.producao_limpezas (maquina_id, data DESC);
CREATE INDEX producao_limpezas_ordem_idx ON public.producao_limpezas (ordem_id);
CREATE INDEX producao_limpezas_empresa_idx ON public.producao_limpezas (estabelecimento_id, data DESC);

CREATE TABLE public.producao_decisoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE DEFAULT public.get_auth_user_estabelecimento_id(),
  tipo text NOT NULL CHECK (tipo IN ('prioridade','agrupamento','remanejamento','hora_extra','reposicao')),
  resumo text NOT NULL,
  detalhes jsonb,
  automatico boolean NOT NULL DEFAULT false,
  registrado_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL DEFAULT public.get_current_usuario_id_safe(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX producao_decisoes_empresa_idx ON public.producao_decisoes (estabelecimento_id, created_at DESC);

-- ============ Acesso ============
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['producao_config','producao_paradas','producao_faltas','producao_horas_extras','producao_apontamentos','producao_bobinas','producao_bobina_usos','producao_requisicoes','producao_limpezas','producao_decisoes'] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY "Internos gerenciam %s" ON public.%I FOR ALL TO authenticated
      USING ((SELECT public.is_usuario_interno((SELECT auth.uid()))) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()))
      WITH CHECK ((SELECT public.is_usuario_interno((SELECT auth.uid()))) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()))$p$, t, t);
  END LOOP;
END $$;

-- ============ Vínculos sempre da mesma empresa ============
CREATE OR REPLACE FUNCTION public.producao_validar_vinculos() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r jsonb := to_jsonb(NEW); e uuid := NEW.estabelecimento_id; v uuid;
BEGIN
  v := nullif(r->>'maquina_id','')::uuid;
  IF v IS NOT NULL AND NOT EXISTS (SELECT 1 FROM producao_maquinas WHERE id = v AND estabelecimento_id = e) THEN RAISE EXCEPTION 'A máquina não pertence a esta empresa'; END IF;
  v := nullif(r->>'ordem_id','')::uuid;
  IF v IS NOT NULL AND NOT EXISTS (SELECT 1 FROM producao_ordens WHERE id = v AND estabelecimento_id = e) THEN RAISE EXCEPTION 'A ordem de produção não pertence a esta empresa'; END IF;
  v := nullif(r->>'produto_id','')::uuid;
  IF v IS NOT NULL AND NOT EXISTS (SELECT 1 FROM produtos WHERE id = v AND estabelecimento_id = e) THEN RAISE EXCEPTION 'O produto não pertence a esta empresa'; END IF;
  v := nullif(r->>'funcionario_id','')::uuid;
  IF v IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuarios WHERE id = v AND estabelecimento_id = e) THEN RAISE EXCEPTION 'O funcionário não pertence a esta empresa'; END IF;
  v := nullif(r->>'bobina_id','')::uuid;
  IF v IS NOT NULL AND NOT EXISTS (SELECT 1 FROM producao_bobinas WHERE id = v AND estabelecimento_id = e) THEN RAISE EXCEPTION 'A bobina não pertence a esta empresa'; END IF;
  v := nullif(r->>'unidade_id','')::uuid;
  IF v IS NOT NULL AND NOT EXISTS (SELECT 1 FROM unidades WHERE id = v AND estabelecimento_id = e) THEN RAISE EXCEPTION 'A unidade não pertence a esta empresa'; END IF;
  v := nullif(r->>'reposicao_unidade_id','')::uuid;
  IF v IS NOT NULL AND NOT EXISTS (SELECT 1 FROM unidades WHERE id = v AND estabelecimento_id = e) THEN RAISE EXCEPTION 'A unidade de destino não pertence a esta empresa'; END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.producao_validar_vinculos() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['producao_paradas','producao_faltas','producao_horas_extras','producao_apontamentos','producao_bobinas','producao_bobina_usos','producao_requisicoes','producao_limpezas'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.producao_validar_vinculos()', t || '_vinculos', t);
  END LOOP;
END $$;

-- ============ Regras da ordem ============
CREATE OR REPLACE FUNCTION public.producao_ordem_preparar() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.motivo := coalesce(NEW.motivo, CASE WHEN NEW.orcamento_id IS NOT NULL THEN 'pedido_cliente' ELSE 'reposicao_estoque' END);
  NEW.data_necessaria := coalesce(NEW.data_necessaria, NEW.data_prevista);
  IF TG_OP = 'INSERT' OR NEW.motivo IS DISTINCT FROM OLD.motivo OR NEW.orcamento_id IS DISTINCT FROM OLD.orcamento_id OR NEW.reposicao_unidade_id IS DISTINCT FROM OLD.reposicao_unidade_id THEN
    IF NEW.motivo = 'pedido_cliente' AND NEW.orcamento_id IS NULL THEN RAISE EXCEPTION 'Informe o pedido do cliente que motivou a produção'; END IF;
    IF NEW.motivo = 'reposicao_estoque' AND NEW.reposicao_unidade_id IS NULL THEN RAISE EXCEPTION 'Informe a unidade que receberá a reposição de estoque'; END IF;
  END IF;
  IF TG_OP = 'INSERT' AND NEW.sequencia = 0 THEN
    SELECT coalesce(max(sequencia), 0) + 1 INTO NEW.sequencia FROM producao_ordens WHERE estabelecimento_id = NEW.estabelecimento_id;
  END IF;
  IF NEW.status = 'em_producao' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'em_producao')
     AND EXISTS (SELECT 1 FROM producao_requisicoes q WHERE q.ordem_id = NEW.id AND q.status IN ('solicitada','entregue')) THEN
    RAISE EXCEPTION 'Confira as matérias-primas no local antes de iniciar a produção';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER producao_ordens_preparar BEFORE INSERT OR UPDATE ON public.producao_ordens FOR EACH ROW EXECUTE FUNCTION public.producao_ordem_preparar();
CREATE TRIGGER producao_ordens_vinculos BEFORE INSERT OR UPDATE ON public.producao_ordens FOR EACH ROW EXECUTE FUNCTION public.producao_validar_vinculos();

-- ============ Apontamento: inicia a ordem e mantém os totais ============
CREATE OR REPLACE FUNCTION public.producao_apontamento_iniciar() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE s text;
BEGIN
  SELECT status INTO s FROM producao_ordens WHERE id = NEW.ordem_id FOR UPDATE;
  IF s IS NULL THEN RAISE EXCEPTION 'Ordem de produção não encontrada'; END IF;
  IF s NOT IN ('aberta','em_producao') THEN RAISE EXCEPTION 'Só é possível apontar em ordens abertas ou em produção'; END IF;
  IF s = 'aberta' THEN UPDATE producao_ordens SET status = 'em_producao' WHERE id = NEW.ordem_id; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER producao_apontamentos_iniciar BEFORE INSERT ON public.producao_apontamentos FOR EACH ROW EXECUTE FUNCTION public.producao_apontamento_iniciar();

CREATE OR REPLACE FUNCTION public.producao_apontamento_totais() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE o uuid;
BEGIN
  FOREACH o IN ARRAY ARRAY[CASE WHEN TG_OP <> 'INSERT' THEN OLD.ordem_id END, CASE WHEN TG_OP <> 'DELETE' THEN NEW.ordem_id END] LOOP
    IF o IS NOT NULL THEN
      UPDATE producao_ordens SET
        quantidade_produzida = coalesce((SELECT sum(quantidade_boa) FROM producao_apontamentos WHERE ordem_id = o), 0),
        quantidade_perda = coalesce((SELECT sum(quantidade_perda) FROM producao_apontamentos WHERE ordem_id = o), 0)
      WHERE id = o;
    END IF;
  END LOOP;
  RETURN NULL;
END $$;
CREATE TRIGGER producao_apontamentos_totais AFTER INSERT OR UPDATE OR DELETE ON public.producao_apontamentos FOR EACH ROW EXECUTE FUNCTION public.producao_apontamento_totais();

-- ============ Bobinas: uso só enquanto está na máquina; conciliação ao retirar ============
CREATE OR REPLACE FUNCTION public.producao_bobina_uso_validar() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM producao_bobinas WHERE id = NEW.bobina_id AND retirada_em IS NOT NULL) THEN
    RAISE EXCEPTION 'Esta bobina já foi retirada da máquina e conciliada';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER producao_bobina_usos_validar BEFORE INSERT OR UPDATE ON public.producao_bobina_usos FOR EACH ROW EXECUTE FUNCTION public.producao_bobina_uso_validar();

CREATE OR REPLACE FUNCTION public.producao_bobina_conciliar() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE usado numeric; perdido numeric;
BEGIN
  IF OLD.retirada_em IS NOT NULL THEN
    IF (NEW.retirada_em, NEW.sobra_pesada, NEW.peso_inicial) IS DISTINCT FROM (OLD.retirada_em, OLD.sobra_pesada, OLD.peso_inicial) THEN
      RAISE EXCEPTION 'A bobina já foi conciliada e não pode ser alterada';
    END IF;
    NEW.perda_conciliada := OLD.perda_conciliada;
    RETURN NEW;
  END IF;
  IF NEW.retirada_em IS NULL THEN NEW.sobra_pesada := NULL; NEW.perda_conciliada := NULL; RETURN NEW; END IF;
  IF NEW.sobra_pesada IS NULL THEN RAISE EXCEPTION 'Informe quanto sobrou na bobina ao retirar da máquina'; END IF;
  IF NEW.sobra_pesada > NEW.peso_inicial THEN RAISE EXCEPTION 'A sobra não pode ser maior que o peso inicial da bobina'; END IF;
  SELECT coalesce(sum(consumo), 0), coalesce(sum(perda), 0) INTO usado, perdido FROM producao_bobina_usos WHERE bobina_id = NEW.id;
  NEW.perda_conciliada := NEW.peso_inicial - usado - perdido - NEW.sobra_pesada;
  NEW.retirado_por := coalesce(NEW.retirado_por, get_current_usuario_id_safe());
  RETURN NEW;
END $$;
CREATE TRIGGER producao_bobinas_conciliar BEFORE UPDATE ON public.producao_bobinas FOR EACH ROW EXECUTE FUNCTION public.producao_bobina_conciliar();

-- ============ Conferência da matéria-prima no local ============
CREATE OR REPLACE FUNCTION public.producao_requisicao_conferir() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.status = 'conferida' AND (TG_OP = 'INSERT' OR OLD.status <> 'conferida') THEN
    IF coalesce(NEW.quantidade_conferida, 0) < NEW.quantidade THEN
      RAISE EXCEPTION 'A quantidade no local é menor que a solicitada';
    END IF;
    NEW.conferido_em := now();
    NEW.conferido_por := coalesce(NEW.conferido_por, get_current_usuario_id_safe());
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER producao_requisicoes_conferir BEFORE INSERT OR UPDATE ON public.producao_requisicoes FOR EACH ROW EXECUTE FUNCTION public.producao_requisicao_conferir();

-- ============ Aplicar um plano aprovado (fila, máquina, agrupamento e previsão) ============
CREATE OR REPLACE FUNCTION public.producao_aplicar_plano(p_itens jsonb, p_tipo text, p_resumo text, p_automatico boolean DEFAULT false)
RETURNS integer LANGUAGE plpgsql SET search_path = public AS $$
DECLARE i jsonb; n integer := 0; afetadas integer;
BEGIN
  IF jsonb_typeof(p_itens) <> 'array' THEN RAISE EXCEPTION 'Plano inválido'; END IF;
  FOR i IN SELECT * FROM jsonb_array_elements(p_itens) LOOP
    UPDATE producao_ordens SET
      sequencia = coalesce((i->>'sequencia')::integer, sequencia),
      maquina_id = CASE WHEN i ? 'maquina_id' THEN nullif(i->>'maquina_id','')::uuid ELSE maquina_id END,
      agrupamento_id = CASE WHEN i ? 'agrupamento_id' THEN nullif(i->>'agrupamento_id','')::uuid ELSE agrupamento_id END,
      data_prevista = coalesce(nullif(i->>'data_prevista','')::date, data_prevista)
    WHERE id = (i->>'id')::uuid AND status IN ('aberta','em_producao');
    GET DIAGNOSTICS afetadas = ROW_COUNT;
    n := n + afetadas;
  END LOOP;
  INSERT INTO producao_decisoes (tipo, resumo, detalhes, automatico) VALUES (p_tipo, p_resumo, p_itens, coalesce(p_automatico, false));
  RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION public.producao_aplicar_plano(jsonb, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.producao_aplicar_plano(jsonb, text, text, boolean) TO authenticated, service_role;
