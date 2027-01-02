ALTER TABLE public.producao_bobina_usos ADD COLUMN apontamento_id uuid REFERENCES public.producao_apontamentos(id) ON DELETE CASCADE;
CREATE INDEX producao_bobina_usos_apontamento_idx ON public.producao_bobina_usos(apontamento_id);
CREATE OR REPLACE FUNCTION public.producao_registrar_apontamento(p_ordem uuid,p_maquina uuid,p_data date,p_boa numeric,p_perda numeric,p_motivo text,p_minutos integer,p_meta numeric,p_pessoas uuid[],p_obs text,p_execucao jsonb,p_usos jsonb DEFAULT '[]'::jsonb) RETURNS uuid LANGUAGE plpgsql SET search_path=public AS $$
DECLARE a uuid; u jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Entre no sistema para apontar a produção'; END IF;
 IF p_execucao IS NULL OR jsonb_typeof(p_usos) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Confira os dados do apontamento'; END IF;
 INSERT INTO public.producao_apontamentos(ordem_id,maquina_id,data,quantidade_boa,quantidade_perda,motivo_perda,minutos_trabalhados,meta_quantidade,operadores,observacoes,execucao)
 VALUES(p_ordem,p_maquina,p_data,p_boa,p_perda,p_motivo,p_minutos,p_meta,p_pessoas,p_obs,p_execucao) RETURNING id INTO a;
 FOR u IN SELECT value FROM jsonb_array_elements(p_usos) LOOP
  IF NOT EXISTS(SELECT 1 FROM public.producao_bobinas b WHERE b.id=(u->>'bobina_id')::uuid AND b.maquina_id=p_maquina AND b.retirada_em IS NULL) THEN RAISE EXCEPTION 'A bobina não está disponível na máquina escolhida'; END IF;
  IF jsonb_typeof(u->'consumo') IS DISTINCT FROM 'number' OR jsonb_typeof(u->'perda') IS DISTINCT FROM 'number' OR (u->>'consumo')::numeric < 0 OR (u->>'perda')::numeric < 0 THEN RAISE EXCEPTION 'Confira o consumo e a perda da bobina'; END IF;
  INSERT INTO public.producao_bobina_usos(bobina_id,ordem_id,data,consumo,perda,apontamento_id)
  VALUES((u->>'bobina_id')::uuid,p_ordem,p_data,(u->>'consumo')::numeric,(u->>'perda')::numeric,a);
 END LOOP;
 RETURN a;
END $$;
REVOKE ALL ON FUNCTION public.producao_registrar_apontamento(uuid,uuid,date,numeric,numeric,text,integer,numeric,uuid[],text,jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.producao_registrar_apontamento(uuid,uuid,date,numeric,numeric,text,integer,numeric,uuid[],text,jsonb,jsonb) TO authenticated;