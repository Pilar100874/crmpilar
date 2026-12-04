CREATE TABLE IF NOT EXISTS public.veiculos_modelos_3d (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  categoria TEXT NOT NULL DEFAULT 'toco_bau_4x2',
  tipo_carroceria TEXT NOT NULL DEFAULT 'bau',
  eixos INTEGER NOT NULL DEFAULT 2 CHECK (eixos BETWEEN 2 AND 9),
  tipo_piso TEXT NOT NULL DEFAULT 'madeira',
  cavalo_codigo TEXT,
  comprimento_cm NUMERIC(8,2) NOT NULL DEFAULT 550,
  largura_cm NUMERIC(8,2) NOT NULL DEFAULT 220,
  altura_cm NUMERIC(8,2) NOT NULL DEFAULT 230,
  peso_util_kg NUMERIC(10,2) NOT NULL DEFAULT 6000,
  autor TEXT,
  licenca TEXT DEFAULT 'Uso próprio',
  fonte_url TEXT,
  observacoes TEXT,
  storage_path TEXT NOT NULL,
  ativo BOOLEAN NOT NULL DEFAULT true,
  criado_por UUID REFERENCES public.usuarios(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.veiculos_modelos_3d TO authenticated;
GRANT ALL ON public.veiculos_modelos_3d TO service_role;

ALTER TABLE public.veiculos_modelos_3d ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuarios internos podem ler modelos 3D"
  ON public.veiculos_modelos_3d FOR SELECT TO authenticated
  USING (public.is_usuario_interno(auth.uid()));

CREATE POLICY "Usuarios internos podem inserir modelos 3D"
  ON public.veiculos_modelos_3d FOR INSERT TO authenticated
  WITH CHECK (public.is_usuario_interno(auth.uid()));

CREATE POLICY "Usuarios internos podem atualizar modelos 3D"
  ON public.veiculos_modelos_3d FOR UPDATE TO authenticated
  USING (public.is_usuario_interno(auth.uid()))
  WITH CHECK (public.is_usuario_interno(auth.uid()));

CREATE POLICY "Usuarios internos podem excluir modelos 3D"
  ON public.veiculos_modelos_3d FOR DELETE TO authenticated
  USING (public.is_usuario_interno(auth.uid()));

ALTER TABLE public.cv_vehicles
  ADD COLUMN IF NOT EXISTS modelo_3d_config JSONB;

CREATE POLICY "Usuarios internos leem arquivos modelos-veiculos-3d"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'modelos-veiculos-3d' AND public.is_usuario_interno(auth.uid()));

CREATE POLICY "Usuarios internos enviam arquivos modelos-veiculos-3d"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'modelos-veiculos-3d' AND public.is_usuario_interno(auth.uid()));

CREATE POLICY "Usuarios internos excluem arquivos modelos-veiculos-3d"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'modelos-veiculos-3d' AND public.is_usuario_interno(auth.uid()));
