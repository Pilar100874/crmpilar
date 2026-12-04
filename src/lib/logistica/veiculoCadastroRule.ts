export interface CvVehicleResumo {
  id: string;
  name: string;
  plate: string;
  vehicle_type: string;
  fleet_type?: string | null;
  unidade_id?: string | null;
  veiculo_id?: string | null;
  active?: boolean;
}

export interface RastreamentoVeiculoResumo {
  id: string;
  placa: string;
  tipo_veiculo?: string | null;
}

export function normalizarPlaca(placa: string | null | undefined): string {
  return (placa ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function ehRegistroPessoa(tipoVeiculo: string | null | undefined): boolean {
  return (tipoVeiculo ?? "").trim().toLowerCase() === "pessoa";
}

export function mapVehicleTypeParaLogistica(vehicleType?: string | null, fleetType?: string | null): string {
  const ft = (fleetType ?? "").trim();
  if (ft) return ft;
  switch ((vehicleType ?? "").toLowerCase()) {
    case "carro":
      return "Carro";
    case "vuc":
      return "Caminhão Leve";
    case "truck":
      return "Caminhão Médio";
    case "carreta":
      return "Caminhão Pesado";
    default:
      return "Outro";
  }
}

export function encontrarCvVehicleVinculado(
  cvVehicles: CvVehicleResumo[],
  rastreamento: { id: string; placa: string },
): CvVehicleResumo | undefined {
  const porId = cvVehicles.find(cv => cv.veiculo_id === rastreamento.id);
  if (porId) return porId;
  const placaNorm = normalizarPlaca(rastreamento.placa);
  if (!placaNorm) return undefined;
  return cvVehicles.find(cv => normalizarPlaca(cv.plate) === placaNorm);
}

export function veiculosDisponiveisParaRastreamento(
  cvVehicles: CvVehicleResumo[],
  rastreamentoVeiculos: RastreamentoVeiculoResumo[],
  editingVeiculoId?: string | null,
): CvVehicleResumo[] {
  const placasJaNoRastreamento = new Set(
    rastreamentoVeiculos
      .filter(v => v.id !== editingVeiculoId && !ehRegistroPessoa(v.tipo_veiculo))
      .map(v => normalizarPlaca(v.placa))
      .filter(Boolean),
  );
  const idsVinculados = new Set(
    rastreamentoVeiculos
      .filter(v => v.id !== editingVeiculoId)
      .map(v => v.id),
  );
  return cvVehicles.filter(cv => {
    if (cv.veiculo_id && idsVinculados.has(cv.veiculo_id)) return false;
    const p = normalizarPlaca(cv.plate);
    if (p && placasJaNoRastreamento.has(p)) return false;
    return true;
  });
}

export function validarInsercaoRastreamento(params: {
  tipoVeiculo: string;
  placa: string;
  cvVehicleId?: string | null;
  cvVehicles: CvVehicleResumo[];
  editandoExistente?: boolean;
}): { ok: boolean; erro?: string; cvVehicle?: CvVehicleResumo } {
  if (ehRegistroPessoa(params.tipoVeiculo)) {
    if (!params.placa.trim()) return { ok: false, erro: "Nome é obrigatório" };
    return { ok: true };
  }

  const selecionado = params.cvVehicleId
    ? params.cvVehicles.find(cv => cv.id === params.cvVehicleId)
    : undefined;
  const placaNorm = normalizarPlaca(selecionado?.plate ?? params.placa);
  const encontrado = selecionado ?? (placaNorm ? params.cvVehicles.find(cv => normalizarPlaca(cv.plate) === placaNorm) : undefined);

  if (!encontrado) {
    if (params.editandoExistente && placaNorm) {
      return { ok: true };
    }
    return {
      ok: false,
      erro: "Somente veículos cadastrados na tela de Veículos podem ser inseridos no Rastreamento.",
    };
  }

  return { ok: true, cvVehicle: encontrado };
}