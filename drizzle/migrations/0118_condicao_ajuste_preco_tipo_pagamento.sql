ALTER TABLE public.condicoes_pagamento
  ADD COLUMN IF NOT EXISTS ajuste_preco_percentual numeric NOT NULL DEFAULT 0;
ALTER TABLE public.condicoes_pagamento
  ADD CONSTRAINT condicoes_pagamento_ajuste_preco_faixa CHECK (ajuste_preco_percentual > -100 AND ajuste_preco_percentual <= 500);
COMMENT ON COLUMN public.condicoes_pagamento.ajuste_preco_percentual IS 'Ajuste no preço dos itens ao usar a condição: positivo = acréscimo, negativo = desconto';

ALTER TABLE public.orcamentos
  ADD COLUMN IF NOT EXISTS tipo_pagamento_id uuid REFERENCES public.tipos_pagamento(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS ajuste_condicao_percentual numeric NOT NULL DEFAULT 0;
ALTER TABLE public.orcamentos
  ADD CONSTRAINT orcamentos_ajuste_condicao_faixa CHECK (ajuste_condicao_percentual > -100 AND ajuste_condicao_percentual <= 500);
COMMENT ON COLUMN public.orcamentos.ajuste_condicao_percentual IS 'Percentual da condição de pagamento já aplicado aos preços dos itens (preco_unitario e preco_original)';