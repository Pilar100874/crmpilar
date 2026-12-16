-- Chave de comparação de telefone: DDD + 8 últimos dígitos (ignora DDI 55 e o nono dígito)
CREATE OR REPLACE FUNCTION public.prospeccao_fone(_v text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT CASE WHEN length(n) IN (10, 11) THEN left(n, 2) || right(n, 8) ELSE NULL END
  FROM (SELECT CASE WHEN length(d) >= 12 AND left(d, 2) = '55' THEN substr(d, 3) ELSE d END AS n
        FROM (SELECT regexp_replace(coalesce(_v, ''), '\D', '', 'g') AS d) s) t
$$;

CREATE TABLE public.prospeccao_contatos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE,
  usuario_id uuid NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  prospeccao_empresa_id uuid REFERENCES public.prospeccao_empresas(id) ON DELETE SET NULL,
  canais text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'preparado' CHECK (status IN ('preparado', 'enviado', 'respondido', 'falhou')),
  erro text,
  assunto text,
  mensagem text,
  enviado_em timestamptz,
  respondido_em timestamptz,
  canal_resposta text,
  tarefa_id uuid REFERENCES public.calendario_tarefas(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX prospeccao_contatos_estab_idx ON public.prospeccao_contatos (estabelecimento_id, status);
CREATE INDEX prospeccao_contatos_usuario_idx ON public.prospeccao_contatos (usuario_id);
CREATE INDEX prospeccao_contatos_empresa_idx ON public.prospeccao_contatos (empresa_id);
CREATE INDEX prospeccao_contatos_customer_idx ON public.prospeccao_contatos (customer_id);
CREATE INDEX prospeccao_contatos_prospect_idx ON public.prospeccao_contatos (prospeccao_empresa_id);
CREATE INDEX prospeccao_contatos_tarefa_idx ON public.prospeccao_contatos (tarefa_id);

GRANT SELECT ON public.prospeccao_contatos TO authenticated;
GRANT ALL ON public.prospeccao_contatos TO service_role;
ALTER TABLE public.prospeccao_contatos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Usuarios veem prospeccoes do estabelecimento" ON public.prospeccao_contatos
  FOR SELECT TO authenticated USING (estabelecimento_id = public.get_auth_user_estabelecimento_id());

-- Vínculos feitos pela prospecção não criam tarefa: a tarefa nasce só quando o cliente responde.
CREATE OR REPLACE FUNCTION public.criar_tarefa_acompanhamento_contato()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_nome text; v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date; v_cfg jsonb; v_dias int;
BEGIN
  IF NEW.usuario_id IS NULL THEN RETURN NEW; END IF;
  IF current_setting('app.prospeccao_sem_tarefa', true) = '1' THEN RETURN NEW; END IF;
  v_cfg := regra_sistema_config(NEW.estabelecimento_id, 'vinc_contato_tarefa');
  IF v_cfg IS NULL THEN RETURN NEW; END IF;
  v_dias := coalesce(nullif(v_cfg->>'dias','')::int, 0);
  IF coalesce((v_cfg->>'evitar_duplicada')::boolean, true) AND EXISTS (SELECT 1 FROM calendario_tarefas WHERE user_id = NEW.usuario_id AND contact_id = NEW.customer_id AND status = 'pending') THEN
    RETURN NEW;
  END IF;
  SELECT nome INTO v_nome FROM customers WHERE id = NEW.customer_id;
  INSERT INTO calendario_tarefas (user_id, estabelecimento_id, contact_id, contact_name, title, description, date, origem, status, is_all_day, data_original)
  VALUES (NEW.usuario_id, NEW.estabelecimento_id, NEW.customer_id, COALESCE(v_nome,'Contato'),
          replace(coalesce(nullif(v_cfg->>'titulo',''),'Acompanhamento: {cliente}'),'{cliente}',COALESCE(v_nome,'Contato')),
          'Tarefa de acompanhamento criada ao vincular o contato ao gerente.',
          v_hoje + v_dias, coalesce(nullif(v_cfg->>'canal',''),'ligacao'), 'pending', true, v_hoje + v_dias);
  RETURN NEW;
EXCEPTION WHEN others THEN
  RAISE WARNING 'criar_tarefa_acompanhamento_contato: %', SQLERRM; RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.criar_tarefa_ao_vincular_empresa()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_nome text; v_contato uuid; v_contato_nome text; v_cfg jsonb; v_dias int;
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF NEW.usuario_id IS NULL THEN RETURN NEW; END IF;
  IF current_setting('app.prospeccao_sem_tarefa', true) = '1' THEN RETURN NEW; END IF;
  v_cfg := regra_sistema_config(NEW.estabelecimento_id, 'vinc_empresa_tarefa');
  IF v_cfg IS NULL THEN RETURN NEW; END IF;
  v_dias := coalesce(nullif(v_cfg->>'dias','')::int, 0);
  SELECT COALESCE(NULLIF(nome_fantasia,''), nome) INTO v_nome FROM empresas WHERE id = NEW.empresa_id;
  SELECT c.id, c.nome INTO v_contato, v_contato_nome
    FROM customer_empresas ce JOIN customers c ON c.id = ce.customer_id
    WHERE ce.empresa_id = NEW.empresa_id ORDER BY c.created_at LIMIT 1;
  IF coalesce((v_cfg->>'evitar_duplicada')::boolean, true) AND EXISTS (
    SELECT 1 FROM calendario_tarefas
    WHERE user_id = NEW.usuario_id AND date = v_hoje + v_dias AND status = 'pending'
      AND ((v_contato IS NOT NULL AND contact_id = v_contato) OR title = 'Novo vínculo: ' || COALESCE(v_nome,'Empresa'))
  ) THEN RETURN NEW; END IF;
  INSERT INTO calendario_tarefas (user_id, estabelecimento_id, contact_id, contact_name, title, description, date, origem, status, is_all_day, data_original)
  VALUES (NEW.usuario_id, NEW.estabelecimento_id, v_contato, COALESCE(v_contato_nome, v_nome, 'Empresa'),
          replace(replace(coalesce(nullif(v_cfg->>'titulo',''),'Novo vínculo: {empresa}'),'{empresa}',COALESCE(v_nome,'Empresa')),'{cliente}',COALESCE(v_contato_nome,'')),
          'Empresa vinculada ao usuário — realizar primeiro contato.', v_hoje + v_dias, coalesce(nullif(v_cfg->>'canal',''),'ligacao'), 'pending', true, v_hoje + v_dias);
  RETURN NEW;
EXCEPTION WHEN others THEN
  RAISE WARNING 'criar_tarefa_ao_vincular_empresa: %', SQLERRM;
  RETURN NEW;
END $function$;

-- Situação do cliente na carteira: novo, sem_responsavel, meu, outro_usuario (interno)
CREATE OR REPLACE FUNCTION public.prospeccao_carteira(_estab uuid, _usuario uuid, _cnpj text, _email text, _fone text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_cnpj text := regexp_replace(coalesce(_cnpj, ''), '\D', '', 'g');
  v_email text := nullif(lower(btrim(coalesce(_email, ''))), '');
  v_fone text := prospeccao_fone(_fone);
  v_emp uuid[]; v_cust uuid[]; v_donos uuid[]; v_nomes text; v_ja timestamptz; v_sit text;
BEGIN
  IF length(v_cnpj) <> 14 THEN v_cnpj := NULL; END IF;
  SELECT coalesce(array_agg(e.id), '{}') INTO v_emp FROM empresas e
   WHERE e.estabelecimento_id = _estab AND (
     (v_cnpj IS NOT NULL AND regexp_replace(coalesce(e.cnpj, ''), '\D', '', 'g') = v_cnpj)
     OR (v_email IS NOT NULL AND lower(btrim(e.email)) = v_email)
     OR (v_fone IS NOT NULL AND (prospeccao_fone(e.whatsapp) = v_fone OR prospeccao_fone(e.telefone) = v_fone)));
  SELECT coalesce(array_agg(DISTINCT c.id), '{}') INTO v_cust FROM customers c
   WHERE c.estabelecimento_id = _estab AND (
     (v_email IS NOT NULL AND lower(btrim(c.email)) = v_email)
     OR (v_fone IS NOT NULL AND (prospeccao_fone(c.telefone) = v_fone OR prospeccao_fone(c.tel) = v_fone))
     OR EXISTS (SELECT 1 FROM customer_empresas ce WHERE ce.customer_id = c.id AND ce.empresa_id = ANY(v_emp)));
  SELECT coalesce(array_agg(DISTINCT x.empresa_id), '{}') INTO v_emp FROM (
    SELECT unnest(v_emp) AS empresa_id
    UNION SELECT ce.empresa_id FROM customer_empresas ce WHERE ce.customer_id = ANY(v_cust)) x;

  SELECT coalesce(array_agg(DISTINCT d.usuario_id), '{}') INTO v_donos FROM (
    SELECT usuario_id FROM empresa_vinculos WHERE empresa_id = ANY(v_emp) AND usuario_id IS NOT NULL
    UNION SELECT usuario_id FROM customer_vinculos WHERE customer_id = ANY(v_cust) AND usuario_id IS NOT NULL) d;
  SELECT max(coalesce(enviado_em, created_at)) INTO v_ja FROM prospeccao_contatos
   WHERE estabelecimento_id = _estab AND status IN ('enviado', 'respondido')
     AND (empresa_id = ANY(v_emp) OR customer_id = ANY(v_cust));

  IF cardinality(v_emp) = 0 AND cardinality(v_cust) = 0 THEN v_sit := 'novo';
  ELSIF _usuario = ANY(v_donos) THEN v_sit := 'meu';
  ELSIF cardinality(v_donos) > 0 THEN v_sit := 'outro_usuario';
    SELECT string_agg(u.nome, ', ' ORDER BY u.nome) INTO v_nomes FROM usuarios u WHERE u.id = ANY(v_donos);
  ELSE v_sit := 'sem_responsavel';
  END IF;
  RETURN jsonb_build_object('situacao', v_sit, 'empresa_id', v_emp[1], 'customer_id', v_cust[1],
                            'responsavel', v_nomes, 'prospectado_em', v_ja);
END $$;

-- Conferência em lote, antes de montar a mensagem
CREATE OR REPLACE FUNCTION public.prospeccao_conferir_carteira(p_itens jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_estab uuid := get_auth_user_estabelecimento_id(); v_usr uuid := get_current_usuario_id(); v_out jsonb := '[]'; i jsonb;
BEGIN
  IF v_estab IS NULL OR v_usr IS NULL THEN RAISE EXCEPTION 'Usuário não identificado'; END IF;
  IF jsonb_typeof(p_itens) <> 'array' OR jsonb_array_length(p_itens) > 200 THEN RAISE EXCEPTION 'Confira no máximo 200 empresas por vez'; END IF;
  FOR i IN SELECT * FROM jsonb_array_elements(p_itens) LOOP
    v_out := v_out || jsonb_build_array(jsonb_build_object('chave', i->>'chave')
      || prospeccao_carteira(v_estab, v_usr, i->>'cnpj', i->>'email', i->>'whatsapp'));
  END LOOP;
  RETURN v_out;
END $$;

-- Cadastra (ou reaproveita) empresa e contato do prospect, sem vínculo e sem tarefa
CREATE OR REPLACE FUNCTION public.prospeccao_preparar_contato(p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_estab uuid := get_auth_user_estabelecimento_id(); v_usr uuid := get_current_usuario_id();
  v_nome text := nullif(btrim(coalesce(p->>'nome', '')), '');
  v_email text := nullif(lower(btrim(coalesce(p->>'email', ''))), '');
  v_dig text := regexp_replace(coalesce(p->>'whatsapp', ''), '\D', '', 'g');
  v_cart jsonb; v_emp uuid; v_cust uuid; v_id uuid; v_fund date; v_cnome text; v_ctel text; v_cmail text;
  v_con text; v_tent int := 0; v_prospect uuid := nullif(p->>'prospeccao_empresa_id', '')::uuid;
BEGIN
  IF v_estab IS NULL OR v_usr IS NULL THEN RAISE EXCEPTION 'Usuário não identificado'; END IF;
  IF v_nome IS NULL THEN RAISE EXCEPTION 'Empresa sem nome'; END IF;
  IF prospeccao_fone(v_dig) IS NULL THEN v_dig := NULL;
  ELSIF left(v_dig, 2) <> '55' OR length(v_dig) < 12 THEN v_dig := '55' || v_dig; END IF;
  IF v_email IS NULL AND v_dig IS NULL THEN RAISE EXCEPTION 'Empresa sem WhatsApp e sem e-mail'; END IF;

  PERFORM pg_advisory_xact_lock(hashtext('prospeccao:' || v_estab::text));
  PERFORM set_config('app.prospeccao_sem_tarefa', '1', true);
  v_cart := prospeccao_carteira(v_estab, v_usr, p->>'cnpj', v_email, v_dig);
  IF v_cart->>'situacao' = 'outro_usuario' THEN
    RAISE EXCEPTION 'Cliente já é da carteira de %', coalesce(v_cart->>'responsavel', 'outro usuário');
  END IF;
  IF v_cart->>'prospectado_em' IS NOT NULL THEN RAISE EXCEPTION 'Esta empresa já recebeu uma prospecção'; END IF;
  v_emp := nullif(v_cart->>'empresa_id', '')::uuid;
  v_cust := nullif(v_cart->>'customer_id', '')::uuid;

  IF v_emp IS NULL THEN
    BEGIN v_fund := nullif(p->>'data_fundacao', '')::date; EXCEPTION WHEN others THEN v_fund := NULL; END;
    INSERT INTO empresas (estabelecimento_id, nome, nome_fantasia, cnpj, email, telefone, whatsapp, whatsapps_vinculados,
        endereco, bairro, cidade, estado, cep, cnae_principal, cnae_descricao, site, porte, situacao_cadastral, data_fundacao,
        status_comercial, origem_prospeccao, tipo_cliente, custom_fields)
    VALUES (v_estab, v_nome, nullif(p->>'nome_fantasia', ''), nullif(p->>'cnpj', ''), v_email, nullif(p->>'telefone', ''),
        nullif(p->>'whatsapp', ''), CASE WHEN nullif(p->>'whatsapp', '') IS NULL THEN '{}'::text[] ELSE ARRAY[p->>'whatsapp'] END,
        nullif(p->>'endereco', ''), nullif(p->>'bairro', ''), nullif(p->>'cidade', ''), nullif(p->>'estado', ''), nullif(p->>'cep', ''),
        nullif(p->>'cnae_principal', ''), nullif(p->>'cnae_descricao', ''), nullif(p->>'site', ''), nullif(p->>'porte', ''),
        nullif(p->>'situacao_cadastral', ''), v_fund, 'prospect', 'prospeccao_automatica', 'B2B',
        jsonb_strip_nulls(jsonb_build_object('descricao', p->>'descricao', 'segmento_nome', p->>'segmento_nome',
          'contato_nome', p->>'contato_nome', 'contato_cargo', p->>'contato_cargo')))
    RETURNING id INTO v_emp;
  END IF;

  IF v_cust IS NULL THEN
    SELECT ce.customer_id INTO v_cust FROM customer_empresas ce WHERE ce.empresa_id = v_emp ORDER BY ce.is_primary DESC NULLS LAST LIMIT 1;
  END IF;
  IF v_cust IS NULL THEN
    v_cnome := coalesce(nullif(p->>'nome_fantasia', ''), v_nome);
    v_ctel := coalesce(v_dig, '');
    v_cmail := coalesce(v_email, '');
    LOOP
      v_tent := v_tent + 1;
      BEGIN
        INSERT INTO customers (nome, telefone, tel, email, estabelecimento_id, empresa_id, ativo, custom_fields)
        VALUES (v_cnome, v_ctel, nullif(p->>'telefone', ''), v_cmail, v_estab, v_emp, true, jsonb_build_object('contato_temporario', true))
        RETURNING id INTO v_cust;
        EXIT;
      EXCEPTION WHEN unique_violation THEN
        GET STACKED DIAGNOSTICS v_con = CONSTRAINT_NAME;
        IF v_tent >= 6 THEN RAISE EXCEPTION 'Não foi possível cadastrar o contato desta empresa'; END IF;
        IF v_con LIKE '%telefone%' THEN
          IF v_dig IS NULL THEN v_ctel := 'sem-telefone-' || substr(md5(random()::text), 1, 8);
          ELSE SELECT id INTO v_cust FROM customers WHERE estabelecimento_id = v_estab AND telefone = v_dig; EXIT WHEN v_cust IS NOT NULL; END IF;
        ELSIF v_con LIKE '%email%' THEN
          IF v_email IS NULL THEN v_cmail := 'prospeccao-' || substr(md5(random()::text), 1, 8) || '@placeholder.local';
          ELSE SELECT id INTO v_cust FROM customers WHERE estabelecimento_id = v_estab AND lower(email) = v_email; EXIT WHEN v_cust IS NOT NULL; END IF;
        ELSE
          v_cnome := coalesce(nullif(p->>'nome_fantasia', ''), v_nome) || ' (' || coalesce(nullif(p->>'cidade', ''), 'prospecção') || CASE WHEN v_tent > 1 THEN ' ' || v_tent ELSE '' END || ')';
        END IF;
      END;
    END LOOP;
  END IF;
  IF v_cust IS NULL THEN RAISE EXCEPTION 'Não foi possível cadastrar o contato desta empresa'; END IF;
  IF NOT EXISTS (SELECT 1 FROM customer_empresas WHERE customer_id = v_cust AND empresa_id = v_emp) THEN
    INSERT INTO customer_empresas (customer_id, empresa_id, is_primary) VALUES (v_cust, v_emp, true);
  END IF;
  -- O WhatsApp só encontra o contato pelo telefone em dígitos
  IF v_dig IS NOT NULL THEN
    BEGIN UPDATE customers SET telefone = v_dig WHERE id = v_cust AND telefone IS DISTINCT FROM v_dig;
    EXCEPTION WHEN unique_violation THEN NULL; END;
  END IF;

  SELECT id INTO v_id FROM prospeccao_contatos
   WHERE usuario_id = v_usr AND empresa_id = v_emp AND status IN ('preparado', 'falhou') ORDER BY created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO prospeccao_contatos (estabelecimento_id, usuario_id, empresa_id, customer_id, prospeccao_empresa_id)
    VALUES (v_estab, v_usr, v_emp, v_cust, v_prospect) RETURNING id INTO v_id;
  ELSE
    UPDATE prospeccao_contatos SET customer_id = v_cust, prospeccao_empresa_id = coalesce(v_prospect, prospeccao_empresa_id),
      status = 'preparado', erro = NULL, updated_at = now() WHERE id = v_id;
  END IF;
  IF v_prospect IS NOT NULL THEN
    UPDATE prospeccao_empresas SET empresa_id = v_emp, importado_em = now(), status = 'importado', updated_at = now()
     WHERE id = v_prospect AND (estabelecimento_id = v_estab OR user_id = auth.uid());
  END IF;
  RETURN jsonb_build_object('contato_id', v_id, 'empresa_id', v_emp, 'customer_id', v_cust, 'whatsapp', v_dig, 'email', v_email);
END $$;

-- Registra o resultado do envio; com mensagem enviada, vincula o cliente a quem fez o primeiro contato (sem tarefa)
CREATE OR REPLACE FUNCTION public.prospeccao_concluir_contato(p_contato uuid, p_canais text[], p_assunto text, p_mensagem text, p_erro text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_usr uuid := get_current_usuario_id(); r prospeccao_contatos%ROWTYPE;
  v_canais text[] := ARRAY(SELECT DISTINCT c FROM unnest(coalesce(p_canais, '{}')) c WHERE c IN ('whatsapp', 'email'));
BEGIN
  IF v_usr IS NULL THEN RAISE EXCEPTION 'Usuário não identificado'; END IF;
  SELECT * INTO r FROM prospeccao_contatos WHERE id = p_contato AND usuario_id = v_usr FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Prospecção não encontrada'; END IF;
  IF r.status NOT IN ('preparado', 'falhou') THEN RETURN jsonb_build_object('status', r.status); END IF;
  IF cardinality(v_canais) = 0 THEN
    UPDATE prospeccao_contatos SET status = 'falhou', erro = left(coalesce(p_erro, 'Mensagem não enviada'), 500), updated_at = now() WHERE id = r.id;
    RETURN jsonb_build_object('status', 'falhou');
  END IF;
  PERFORM set_config('app.prospeccao_sem_tarefa', '1', true);
  INSERT INTO empresa_vinculos (empresa_id, estabelecimento_id, usuario_id)
  SELECT r.empresa_id, r.estabelecimento_id, v_usr
   WHERE NOT EXISTS (SELECT 1 FROM empresa_vinculos WHERE empresa_id = r.empresa_id AND usuario_id = v_usr AND vendedor_id IS NULL);
  INSERT INTO customer_vinculos (customer_id, estabelecimento_id, usuario_id)
  SELECT ce.customer_id, r.estabelecimento_id, v_usr FROM customer_empresas ce
   WHERE ce.empresa_id = r.empresa_id
     AND NOT EXISTS (SELECT 1 FROM customer_vinculos cv WHERE cv.customer_id = ce.customer_id AND cv.usuario_id = v_usr);
  UPDATE prospeccao_contatos SET status = 'enviado', canais = v_canais, assunto = left(p_assunto, 300),
    mensagem = left(p_mensagem, 4000), erro = left(p_erro, 500), enviado_em = now(), updated_at = now() WHERE id = r.id;
  RETURN jsonb_build_object('status', 'enviado');
END $$;

-- Resposta do cliente: marca a prospecção e cria a única tarefa para o usuário continuar a conversa (interno)
CREATE OR REPLACE FUNCTION public.prospeccao_marcar_resposta(_contato uuid, _canal text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r prospeccao_contatos%ROWTYPE; v_tarefa uuid; v_cliente text; v_empresa text;
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date; v_rot text := CASE WHEN _canal = 'email' THEN 'e-mail' ELSE 'WhatsApp' END;
BEGIN
  UPDATE prospeccao_contatos SET status = 'respondido', respondido_em = now(), canal_resposta = _canal, updated_at = now()
   WHERE id = _contato AND status = 'enviado' RETURNING * INTO r;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT nome INTO v_cliente FROM customers WHERE id = r.customer_id;
  SELECT coalesce(nullif(nome_fantasia, ''), nome) INTO v_empresa FROM empresas WHERE id = r.empresa_id;
  INSERT INTO calendario_tarefas (user_id, estabelecimento_id, contact_id, contact_name, title, description, date, origem,
      origem_sub_item, status, is_all_day, data_original, modo_criacao, motivo)
  VALUES (r.usuario_id, r.estabelecimento_id, r.customer_id, coalesce(v_cliente, v_empresa, 'Contato'),
      'Continuar conversa: ' || coalesce(v_empresa, v_cliente, 'prospect'),
      'O cliente respondeu à prospecção por ' || v_rot || '. Continue a conversa.',
      v_hoje, CASE WHEN _canal = 'email' THEN 'email_recebido' ELSE 'whatsapp' END, 'prospeccao_resposta',
      'pending', true, v_hoje, 'automatico', 'Cliente respondeu à prospecção automática por ' || v_rot)
  RETURNING id INTO v_tarefa;
  UPDATE prospeccao_contatos SET tarefa_id = v_tarefa WHERE id = r.id;
  RETURN v_tarefa;
END $$;

CREATE OR REPLACE FUNCTION public.prospeccao_resposta_whatsapp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_estab uuid; v_cust uuid; v_fone text; x record;
BEGIN
  IF NEW.sender IS DISTINCT FROM 'customer' THEN RETURN NEW; END IF;
  BEGIN
    SELECT c.estabelecimento_id, c.customer_id, prospeccao_fone(cu.telefone) INTO v_estab, v_cust, v_fone
      FROM conversations c LEFT JOIN customers cu ON cu.id = c.customer_id WHERE c.id = NEW.conversation_id;
    IF v_cust IS NULL THEN RETURN NEW; END IF;
    FOR x IN SELECT pc.id FROM prospeccao_contatos pc JOIN customers cp ON cp.id = pc.customer_id
              WHERE pc.status = 'enviado' AND pc.estabelecimento_id = v_estab
                AND (pc.customer_id = v_cust OR (v_fone IS NOT NULL AND prospeccao_fone(cp.telefone) = v_fone)) LOOP
      PERFORM prospeccao_marcar_resposta(x.id, 'whatsapp');
    END LOOP;
  EXCEPTION WHEN others THEN RAISE WARNING 'prospeccao_resposta_whatsapp: %', SQLERRM;
  END;
  RETURN NEW;
END $$;
CREATE TRIGGER prospeccao_resposta_whatsapp_trg AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.prospeccao_resposta_whatsapp();

-- E-mails recebidos lidos na caixa de entrada do usuário: [{email, data}]
CREATE OR REPLACE FUNCTION public.prospeccao_registrar_respostas_email(p_emails jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_usr uuid := get_current_usuario_id(); x record; v_n int := 0; v_data timestamptz;
BEGIN
  IF v_usr IS NULL THEN RAISE EXCEPTION 'Usuário não identificado'; END IF;
  IF jsonb_typeof(p_emails) <> 'array' OR jsonb_array_length(p_emails) > 500 THEN RETURN 0; END IF;
  FOR x IN
    SELECT DISTINCT pc.id, pc.enviado_em, i->>'data' AS data
      FROM jsonb_array_elements(p_emails) i
      JOIN prospeccao_contatos pc ON pc.usuario_id = v_usr AND pc.status = 'enviado' AND 'email' = ANY(pc.canais)
      JOIN customers c ON c.id = pc.customer_id
      JOIN empresas e ON e.id = pc.empresa_id
     WHERE nullif(lower(btrim(i->>'email')), '') IN (lower(btrim(c.email)), lower(btrim(e.email)))
  LOOP
    BEGIN v_data := nullif(x.data, '')::timestamptz; EXCEPTION WHEN others THEN v_data := NULL; END;
    IF v_data IS NOT NULL AND v_data <= x.enviado_em THEN CONTINUE; END IF;
    IF prospeccao_marcar_resposta(x.id, 'email') IS NOT NULL THEN v_n := v_n + 1; END IF;
  END LOOP;
  RETURN v_n;
END $$;

REVOKE ALL ON FUNCTION public.prospeccao_carteira(uuid, uuid, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prospeccao_marcar_resposta(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prospeccao_resposta_whatsapp() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prospeccao_conferir_carteira(jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.prospeccao_preparar_contato(jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.prospeccao_concluir_contato(uuid, text[], text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.prospeccao_registrar_respostas_email(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prospeccao_conferir_carteira(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.prospeccao_preparar_contato(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.prospeccao_concluir_contato(uuid, text[], text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.prospeccao_registrar_respostas_email(jsonb) TO authenticated;