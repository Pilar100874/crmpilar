CREATE TABLE public.veiculos_custos_comuns (
 estabelecimento_id uuid PRIMARY KEY REFERENCES public.estabelecimentos(id),
 horas_mensais numeric NOT NULL CHECK (horas_mensais > 0),
 valor_ajudante numeric NOT NULL CHECK (valor_ajudante >= 0),
 valor_refeicao numeric NOT NULL CHECK (valor_refeicao >= 0),
 jornada_base_dia numeric NOT NULL CHECK (jornada_base_dia > 0),
 adic_hora_extra_perc numeric NOT NULL CHECK (adic_hora_extra_perc >= 0)
);
GRANT SELECT, INSERT, UPDATE ON public.veiculos_custos_comuns TO authenticated;
GRANT ALL ON public.veiculos_custos_comuns TO service_role;
ALTER TABLE public.veiculos_custos_comuns ENABLE ROW LEVEL SECURITY;
CREATE POLICY custos_comuns_select ON public.veiculos_custos_comuns FOR SELECT TO authenticated USING (estabelecimento_id IN (SELECT estabelecimento_id FROM public.usuarios WHERE auth_user_id = (SELECT auth.uid())) OR EXISTS (SELECT 1 FROM public.administradores WHERE id = (SELECT auth.uid())));
CREATE POLICY custos_comuns_insert ON public.veiculos_custos_comuns FOR INSERT TO authenticated WITH CHECK (estabelecimento_id IN (SELECT estabelecimento_id FROM public.usuarios WHERE auth_user_id = (SELECT auth.uid())) OR EXISTS (SELECT 1 FROM public.administradores WHERE id = (SELECT auth.uid())));
CREATE POLICY custos_comuns_update ON public.veiculos_custos_comuns FOR UPDATE TO authenticated USING (estabelecimento_id IN (SELECT estabelecimento_id FROM public.usuarios WHERE auth_user_id = (SELECT auth.uid())) OR EXISTS (SELECT 1 FROM public.administradores WHERE id = (SELECT auth.uid()))) WITH CHECK (estabelecimento_id IN (SELECT estabelecimento_id FROM public.usuarios WHERE auth_user_id = (SELECT auth.uid())) OR EXISTS (SELECT 1 FROM public.administradores WHERE id = (SELECT auth.uid())));
INSERT INTO public.veiculos_custos_comuns SELECT estabelecimento_id, min(horas_mensais), min(valor_ajudante), min(valor_refeicao), min(jornada_base_dia), min(adic_hora_extra_perc) FROM public.veiculos_custos GROUP BY estabelecimento_id HAVING count(DISTINCT ROW(horas_mensais,valor_ajudante,valor_refeicao,jornada_base_dia,adic_hora_extra_perc)) = 1 AND min(horas_mensais)>0 AND min(jornada_base_dia)>0 AND min(valor_ajudante)>=0 AND min(valor_refeicao)>=0 AND min(adic_hora_extra_perc)>=0 AND count(horas_mensais)=count(*) AND count(valor_ajudante)=count(*) AND count(valor_refeicao)=count(*) AND count(jornada_base_dia)=count(*) AND count(adic_hora_extra_perc)=count(*);
CREATE FUNCTION public.aplicar_custos_comuns_veiculo() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.veiculos_custos_comuns%ROWTYPE;
BEGIN
 SELECT * INTO c FROM public.veiculos_custos_comuns WHERE estabelecimento_id=NEW.estabelecimento_id;
 IF FOUND THEN
 NEW.horas_mensais:=c.horas_mensais; NEW.valor_ajudante:=c.valor_ajudante; NEW.valor_refeicao:=c.valor_refeicao; NEW.jornada_base_dia:=c.jornada_base_dia; NEW.adic_hora_extra_perc:=c.adic_hora_extra_perc;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.aplicar_custos_comuns_veiculo() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER aplicar_custos_comuns_veiculo BEFORE INSERT OR UPDATE ON public.veiculos_custos FOR EACH ROW EXECUTE FUNCTION public.aplicar_custos_comuns_veiculo();
CREATE FUNCTION public.sincronizar_custos_comuns_veiculos() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 UPDATE public.veiculos_custos SET horas_mensais=NEW.horas_mensais,valor_ajudante=NEW.valor_ajudante,valor_refeicao=NEW.valor_refeicao,jornada_base_dia=NEW.jornada_base_dia,adic_hora_extra_perc=NEW.adic_hora_extra_perc WHERE estabelecimento_id=NEW.estabelecimento_id;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.sincronizar_custos_comuns_veiculos() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER sincronizar_custos_comuns_veiculos AFTER INSERT OR UPDATE ON public.veiculos_custos_comuns FOR EACH ROW EXECUTE FUNCTION public.sincronizar_custos_comuns_veiculos();
COMMENT ON TABLE public.veiculos_custos_comuns IS 'Fonte única de valores comuns aos custos de veículos; as colunas nas linhas de custos são espelhos mantidos por triggers para consumidores existentes.';