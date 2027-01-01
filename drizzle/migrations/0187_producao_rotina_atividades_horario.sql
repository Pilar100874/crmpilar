ALTER TABLE public.producao_rotina_atividades
  ADD COLUMN hora_inicio time;

COMMENT ON COLUMN public.producao_rotina_atividades.hora_inicio IS 'Horário de início da atividade na agenda visual da Rotina do Dia; vazio em registros antigos até o primeiro posicionamento.';
