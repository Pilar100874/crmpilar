DO $$ DECLARE v_def text; BEGIN
 SELECT pg_get_functiondef('public.estoque_cancelar_separacao(uuid,text)'::regprocedure) INTO v_def;
 v_def := replace(v_def, 'v_local := btrim(p_local_material);', $replace$v_local := regexp_replace(p_local_material, '^[[:space:]' || chr(160) || chr(65279) || ']+|[[:space:]' || chr(160) || chr(65279) || ']+$', '', 'g');$replace$);
 EXECUTE v_def;
END $$;