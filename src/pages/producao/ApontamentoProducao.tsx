import { Navigate, useSearchParams } from "react-router-dom";

/** The standalone note screen was folded into Rotina do Dia → Apontamento; old links and bookmarks land there. */
export default function ApontamentoProducao() {
  const [params] = useSearchParams(), destino = new URLSearchParams({ aba: "rotina", ver: "historico" }), data = params.get("data") ?? "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(data)) destino.set("data", data);
  if (params.get("aba") === "bobinas") destino.set("bobinas", "1");
  return <Navigate to={`/producao/encarregado?${destino}`} replace />;
}
