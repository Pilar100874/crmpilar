ALTER TABLE public.estoque_setores ADD COLUMN tipo_armazenagem text NOT NULL DEFAULT 'porta_paletes', ADD COLUMN largura_modulo_cm numeric NOT NULL DEFAULT 250, ADD COLUMN profundidade_modulo_cm numeric NOT NULL DEFAULT 120, ADD COLUMN altura_util_cm numeric NOT NULL DEFAULT 300;
ALTER TABLE public.estoque_setores ADD CONSTRAINT estoque_setor_tipo_armazenagem CHECK (tipo_armazenagem IN ('porta_paletes','chao')), ADD CONSTRAINT estoque_setor_medidas CHECK (largura_modulo_cm > 0 AND largura_modulo_cm <= 2000 AND profundidade_modulo_cm > 0 AND profundidade_modulo_cm <= 2000 AND altura_util_cm > 0 AND altura_util_cm <= 2000), ADD CONSTRAINT estoque_setor_chao_nivel CHECK (tipo_armazenagem <> 'chao' OR niveis = 1);
CREATE OR REPLACE FUNCTION public.estoque_criar_setor_dimensional(p_nome text, p_layout text, p_ruas integer, p_modulos integer, p_niveis integer, p_posicoes integer, p_tipo text, p_largura numeric, p_profundidade numeric, p_altura numeric) RETURNS uuid LANGUAGE plpgsql SET search_path = public AS $function$
DECLARE v_id uuid;
BEGIN
IF p_tipo IS NULL OR p_tipo NOT IN ('porta_paletes','chao') OR (p_tipo = 'chao' AND p_niveis <> 1) THEN RAISE EXCEPTION 'Tipo de armazenamento inválido; áreas no chão possuem um nível'; END IF;
IF p_largura IS NULL OR p_profundidade IS NULL OR p_altura IS NULL OR NOT (p_largura > 0 AND p_largura <= 2000 AND p_profundidade > 0 AND p_profundidade <= 2000 AND p_altura > 0 AND p_altura <= 2000) THEN RAISE EXCEPTION 'Informe medidas maiores que zero e até 2.000 cm'; END IF;
v_id := public.estoque_criar_setor(p_nome,p_layout,p_ruas,p_modulos,p_niveis,p_posicoes);
UPDATE public.estoque_setores SET tipo_armazenagem=p_tipo, largura_modulo_cm=p_largura, profundidade_modulo_cm=p_profundidade, altura_util_cm=p_altura WHERE id=v_id;
RETURN v_id;
END $function$;
REVOKE EXECUTE ON FUNCTION public.estoque_criar_setor_dimensional(text,text,integer,integer,integer,integer,text,numeric,numeric,numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estoque_criar_setor_dimensional(text,text,integer,integer,integer,integer,text,numeric,numeric,numeric) TO authenticated, service_role;