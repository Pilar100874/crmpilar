/** Small helpers shared by the packing bench and the pallet assembly, so labels and number parsing never drift between them. */
import type { FormatoEtiquetaSeparacao } from "@/lib/estoque/etiquetaSeparacao";

export const FORMATOS: { id: FormatoEtiquetaSeparacao; nome: string }[] = [{ id: "termica", nome: "Etiqueta 100 × 75 mm" }, { id: "a4", nome: "Folha A4 · 8 por folha" }];
export const numeroPedido = (id: string) => `#${id.slice(0, 8).toUpperCase()}`;
export const numero = (valor: number) => valor.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
export const ler = (texto: string) => texto.trim() === "" ? NaN : Number(texto.replace(/\./g, "").replace(",", "."));
export const mensagem = (e: unknown) => e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "Tente novamente.";
/** Labels printed from a preview address would open the preview, so they always point at the published app. */
export const origemEtiqueta = () => /localhost|lovable\.app|lovableproject\.com/.test(window.location.hostname) ? "https://crm.pilar.com.br" : window.location.origin;
