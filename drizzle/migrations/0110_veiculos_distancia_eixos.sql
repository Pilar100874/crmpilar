ALTER TABLE public.cv_vehicles
  ADD COLUMN distancia_entre_eixos_cm numeric CHECK (distancia_entre_eixos_cm IS NULL OR distancia_entre_eixos_cm > 0),
  ADD COLUMN distancia_apoio_dianteiro_cm numeric CHECK (distancia_apoio_dianteiro_cm IS NULL OR distancia_apoio_dianteiro_cm >= 0);
COMMENT ON COLUMN public.cv_vehicles.distancia_entre_eixos_cm IS 'Rígido: do eixo dianteiro ao centro dos eixos traseiros. Carreta (5+ eixos): do pino-rei ao centro dos eixos da carreta.';
COMMENT ON COLUMN public.cv_vehicles.distancia_apoio_dianteiro_cm IS 'Rígido: do eixo dianteiro ao início da carroceria. Carreta (5+ eixos): do início da carroceria ao pino-rei.';