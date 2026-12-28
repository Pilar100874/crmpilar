CREATE TABLE public.producao_ajustes_itens (estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id), item_id text NOT NULL, data_producao date NOT NULL, quantidade numeric CHECK (quantidade > 0), atualizado_por uuid REFERENCES public.usuarios(id), updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (estabelecimento_id, item_id));
CREATE INDEX producao_ajustes_usuario_idx ON public.producao_ajustes_itens(atualizado_por);
GRANT SELECT ON public.producao_ajustes_itens TO authenticated;
GRANT ALL ON public.producao_ajustes_itens TO service_role;
ALTER TABLE public.producao_ajustes_itens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Internos leem ajustes de producao" ON public.producao_ajustes_itens FOR SELECT TO authenticated USING ((SELECT public.is_usuario_interno(auth.uid())) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()));
CREATE FUNCTION public.producao_ajustar_itens(p_itens jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e uuid; u uuid; i jsonb; k text; dt date; q numeric; partes text[]; prod uuid; un uuid; ped uuid; o public.producao_ordens%ROWTYPE; rep boolean;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_usuario_interno(auth.uid()) THEN RAISE EXCEPTION 'Acesso não autorizado'; END IF;
 e := public.get_auth_user_estabelecimento_id();
 SELECT id INTO u FROM public.usuarios WHERE auth_id = auth.uid() AND estabelecimento_id=e LIMIT 1;
 IF e IS NULL OR u IS NULL THEN RAISE EXCEPTION 'Usuário interno não localizado'; END IF;
 IF jsonb_typeof(p_itens) IS DISTINCT FROM 'array' OR jsonb_array_length(p_itens) = 0 THEN RAISE EXCEPTION 'Informe os itens'; END IF;
 FOR i IN SELECT value FROM jsonb_array_elements(p_itens) LOOP
 k:=i->>'id'; dt:=(i->>'data')::date; q:=(i->>'quantidade')::numeric; rep:=false;
 IF dt IS NULL OR (q IS NOT NULL AND q<=0) THEN RAISE EXCEPTION 'Informe data e quantidade válidas'; END IF;
 partes:=string_to_array(k, ':');
 IF partes[1]='necessidade' THEN
  IF array_length(partes,1)<>3 THEN RAISE EXCEPTION 'Item inválido'; END IF;
  prod:=partes[2]::uuid; un:=partes[3]::uuid;
  IF NOT EXISTS (SELECT 1 FROM public.estoque_saldos_unidade s JOIN public.produtos p ON p.id=s.produto_id JOIN public.unidades n ON n.id=s.unidade_id WHERE s.produto_id=prod AND s.unidade_id=un AND s.estabelecimento_id=e AND p.estabelecimento_id=e AND n.estabelecimento_id=e AND p.produzido AND s.estoque_minimo>0) THEN RAISE EXCEPTION 'Reposição não encontrada'; END IF; rep:=true;
 ELSIF partes[1]='necessidade-pedido' THEN
  IF array_length(partes,1)<>3 THEN RAISE EXCEPTION 'Item inválido'; END IF;
  ped:=partes[2]::uuid; prod:=partes[3]::uuid;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentos r JOIN public.orcamento_itens t ON t.orcamento_id=r.id JOIN public.produtos p ON p.id=t.produto_id WHERE r.id=ped AND t.produto_id=prod AND r.estabelecimento_id=e AND r.etapa='pedido' AND p.estabelecimento_id=e AND p.produzido) THEN RAISE EXCEPTION 'Item de pedido não encontrado'; END IF;
 ELSE
  SELECT * INTO o FROM public.producao_ordens WHERE id=k::uuid AND estabelecimento_id=e AND status IN ('aberta','em_producao') FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Ordem aberta não encontrada'; END IF;
  rep:=o.motivo='reposicao_estoque';
  IF q IS NOT NULL AND q<o.quantidade_produzida THEN RAISE EXCEPTION 'Quantidade menor que a já produzida'; END IF;
 END IF;
 IF q IS NOT NULL AND NOT rep THEN RAISE EXCEPTION 'Quantidade só pode ser alterada para estoque mínimo'; END IF;
 INSERT INTO public.producao_ajustes_itens(estabelecimento_id,item_id,data_producao,quantidade,atualizado_por) VALUES(e,k,dt,q,u)
 ON CONFLICT(estabelecimento_id,item_id) DO UPDATE SET data_producao=excluded.data_producao, quantidade=COALESCE(excluded.quantidade,producao_ajustes_itens.quantidade), atualizado_por=u, updated_at=now();
 IF partes[1] NOT IN ('necessidade','necessidade-pedido') THEN
  UPDATE public.producao_ordens SET data_necessaria=dt, quantidade=COALESCE(q,quantidade) WHERE id=k::uuid AND estabelecimento_id=e;
 END IF;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.producao_ajustar_itens(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.producao_ajustar_itens(jsonb) TO authenticated;