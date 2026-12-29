CREATE INDEX IF NOT EXISTS producao_servicos_avulsos_setor_idx ON public.producao_servicos_avulsos (setor_id);
CREATE INDEX IF NOT EXISTS producao_rotina_atividades_func_idx ON public.producao_rotina_atividades (funcionario_id);
CREATE INDEX IF NOT EXISTS producao_rotina_atividades_servico_idx ON public.producao_rotina_atividades (servico_id);
CREATE INDEX IF NOT EXISTS producao_rotina_atividades_setor_idx ON public.producao_rotina_atividades (setor_id);
CREATE INDEX IF NOT EXISTS producao_rotina_atividades_criado_por_idx ON public.producao_rotina_atividades (criado_por);