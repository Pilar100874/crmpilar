ALTER TABLE public.estoque_setores ADD COLUMN IF NOT EXISTS planta_modulos jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.estoque_setores ADD CONSTRAINT estoque_planta_objeto CHECK (jsonb_typeof(planta_modulos) = 'object');
CREATE OR REPLACE FUNCTION public.estoque_criar_setor_planta(p_nome text,p_layout text,p_ruas integer,p_modulos integer,p_niveis integer,p_posicoes integer,p_tipo text,p_largura numeric,p_profundidade numeric,p_altura numeric,p_planta jsonb)
RETURNS uuid LANGUAGE plpgsql SET search_path=public AS $$
DECLARE v_id uuid;
BEGIN
IF p_planta IS NULL OR jsonb_typeof(p_planta) <> 'object' THEN RAISE EXCEPTION 'Planta inválida'; END IF;
v_id := public.estoque_criar_setor_dimensional(p_nome,p_layout,p_ruas,p_modulos,p_niveis,p_posicoes,p_tipo,p_largura,p_profundidade,p_altura);
UPDATE public.estoque_setores SET planta_modulos=p_planta WHERE id=v_id;
RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.estoque_criar_setor_planta(text,text,integer,integer,integer,integer,text,numeric,numeric,numeric,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estoque_criar_setor_planta(text,text,integer,integer,integer,integer,text,numeric,numeric,numeric,jsonb) TO authenticated, service_role;