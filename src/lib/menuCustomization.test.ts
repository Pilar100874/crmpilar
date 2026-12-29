import { describe, expect, it, vi } from "vitest";
import { BarChart3, MessageSquare } from "lucide-react";
import type { MenuItem } from "@/components/Layout";
import { applyAdminFooterCustomization, applyMenuCustomization, applyUserFooterCustomization, getEffectiveMainCustomization, type MenuCustomization } from "./menuCustomization";
import {MENUS_OPERACIONAIS} from './menusOperacionais';

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/lib/estabelecimentoUtils", () => ({ getEstabelecimentoId: vi.fn() }));

const base: MenuItem[] = [{ id: "Atendimento", title: "Chats", icon: MessageSquare, subItems: [
  { id: "Painel Chats", title: "Painel", url: "/atendimento", icon: MessageSquare },
  { id: "Jornada Equipe", title: "Jornada da equipe", url: "/jornada-equipe", icon: BarChart3 },
] }];

describe("novos programas no menu personalizado", () => {
  it('mantém Compras, Estoque e Faturamento como itens únicos na raiz e remove containers antigos sem alterar outros menus salvos', () => {
    const custom: MenuCustomization = {version:1,roots:[{kind:'container',id:'meu-menu',title:'Meu menu',children:[{kind:'program',programId:'Faturamento'},{kind:'program',programId:'Painel Chats'}]},{kind:'program',programId:'Motor próprio NF-e'},{kind:'container',id:'c-Estoque',title:'Estoque',children:[{kind:'program',programId:'Saldos de Estoque'},{kind:'program',programId:'Config Estoque'}]},{kind:'container',id:'c-Compras',title:'Compras',children:[{kind:'program',programId:'Necessidade de Compra'},{kind:'program',programId:'Config Compras'}]},{kind:'container',id:'c-Módulo Faturamento',title:'Faturamento',children:[{kind:'program',programId:'Painel de Faturamento'},{kind:'program',programId:'Mais Faturamento'},{kind:'program',programId:'Config Faturamento'}]},{kind:'container',id:'g-Compras-Configurações',title:'Configurações',children:[{kind:'program',programId:'Config Estab Condicoes Pagamento'}]}]};
    const effective = getEffectiveMainCustomization([...base,...MENUS_OPERACIONAIS],custom);
    for (const menu of MENUS_OPERACIONAIS) {
      expect(effective.roots).toContainEqual({kind:'program',programId:menu.id});
      expect(effective.roots.find(n => n.kind === 'container' && n.id === `c-${menu.id}`)).toBeUndefined();
    }
    expect(effective.roots.find(n => n.kind === 'container' && n.id === 'c-Módulo Faturamento')).toBeUndefined();
    expect(effective.roots.find(n => n.kind === 'container' && n.id === 'meu-menu')).toEqual({kind:'container',id:'meu-menu',title:'Meu menu',children:[{kind:'program',programId:'Painel Chats'}]});
    expect(custom.roots).toHaveLength(6);
    expect(JSON.stringify(effective)).not.toContain('Motor próprio NF-e');
    expect(JSON.stringify(effective)).not.toContain('Config Estoque');
    expect(JSON.stringify(effective)).not.toContain('Saldos de Estoque');
    expect(JSON.stringify(effective)).not.toContain('Necessidade de Compra');
    expect(JSON.stringify(effective)).not.toContain('Config Compras');
    expect(JSON.stringify(effective)).not.toContain('Mais Faturamento');
    expect(JSON.stringify(effective)).not.toContain('Config Faturamento');
    const again = getEffectiveMainCustomization([...base,...MENUS_OPERACIONAIS],effective);
    expect(again).toEqual(effective);
  });
  it("insere Jornada da equipe dentro de Chats sem alterar a personalização salva", () => {
    const custom: MenuCustomization = { version: 1, roots: [{ kind: "container", id: "c-Atendimento", title: "Chats", children: [{ kind: "program", programId: "Painel Chats" }] }] };
    const effective = getEffectiveMainCustomization(base, custom);
    const chats = effective.roots.find(n => n.kind === "container" && n.id === "c-Atendimento");
    expect(chats?.kind === "container" ? chats.children : []).toContainEqual({ kind: "program", programId: "Jornada Equipe" });
    expect(effective.roots).not.toContainEqual({ kind: "program", programId: "Jornada Equipe" });
    expect(custom.roots[0]).toEqual({ kind: "container", id: "c-Atendimento", title: "Chats", children: [{ kind: "program", programId: "Painel Chats" }] });
  });
  it("preserva um programa explicitamente posicionado fora da categoria original", () => {
    const custom: MenuCustomization = { version: 1, roots: [{ kind: "program", programId: "Jornada Equipe" }, { kind: "container", id: "c-Atendimento", title: "Chats", children: [{ kind: "program", programId: "Painel Chats" }] }] };
    const effective = getEffectiveMainCustomization(base, custom);
    expect(effective.roots[0]).toEqual({ kind: "program", programId: "Jornada Equipe" });
    const chats = effective.roots.find(n => n.kind === "container" && n.id === "c-Atendimento");
    expect(chats?.kind === "container" ? chats.children : []).not.toContainEqual({ kind: "program", programId: "Jornada Equipe" });
  });
  it("não reexibe o Orçamento independente salvo em uma personalização antiga", () => {
    const baseComVendas: MenuItem[] = [...base, { id: "Vendas", title: "Vendas", icon: BarChart3, subItems: [
      { id: "Pedidos Recebidos", title: "Pedidos Recebidos", url: "/pedidos-recebidos", icon: BarChart3 },
    ] }];
    const antigo: MenuCustomization = { version: 1, roots: [{ kind: "container", id: "c-Vendas", title: "Vendas", children: [
      { kind: "program", programId: "Orçamento" },
      { kind: "program", programId: "Pedidos Recebidos" },
    ] }] };
    localStorage.setItem("menu_customization_v1", JSON.stringify(antigo));
    try {
      const aplicado = applyMenuCustomization(baseComVendas);
      expect(JSON.stringify(aplicado)).not.toContain("Orçamento");
      expect(JSON.stringify(aplicado)).not.toContain("/orcamentos");
      expect(JSON.stringify(aplicado)).toContain("Pedidos Recebidos");
    } finally {
      localStorage.removeItem("menu_customization_v1");
    }
  });
  it("move a produção para o PCP em uma personalização antiga", () => {
    const idsProducao = [
      "Mesa do Encarregado",
      "Apontamento da Produção",
      "Metas de Produção",
      "Análise da Produção",
      "Produção Modo TV",
      "Produção Rotina do Setor",
      "Serviços Avulsos da Produção",
    ];
    const baseComPcp: MenuItem[] = [
      { id: "Vendas", title: "Vendas", icon: BarChart3, subItems: [
        { id: "Monitor de Pedidos", title: "Monitor de Pedidos", url: "/monitor-pedidos", icon: BarChart3 },
      ] },
      { id: "PCP", title: "PCP", icon: BarChart3, subItems: idsProducao.map((id) => ({
        id, title: id, url: `/producao/${id}`, icon: BarChart3,
      })) },
    ];
    const antigo: MenuCustomization = { version: 1, roots: [{ kind: "container", id: "c-Vendas", title: "Vendas", children: [
      { kind: "program", programId: "Monitor de Pedidos" },
      ...idsProducao.map((programId) => ({ kind: "program" as const, programId })),
    ] }] };

    const effective = getEffectiveMainCustomization(baseComPcp, antigo);
    const pcp = effective.roots.find((n) => n.kind === "container" && n.id === "c-PCP");
    const vendas = effective.roots.find((n) => n.kind === "container" && n.id === "c-Vendas");

    expect(pcp?.kind === "container" ? pcp.children : []).toEqual(
      idsProducao.map((programId) => ({ kind: "program", programId })),
    );
    expect(vendas?.kind === "container" ? vendas.children : []).toEqual([
      { kind: "program", programId: "Monitor de Pedidos" },
    ]);
    expect(getEffectiveMainCustomization(baseComPcp, effective)).toEqual(effective);
    expect(antigo.roots[0]).toEqual({ kind: "container", id: "c-Vendas", title: "Vendas", children: [
      { kind: "program", programId: "Monitor de Pedidos" },
      ...idsProducao.map((programId) => ({ kind: "program" as const, programId })),
    ] });
  });
  it("remove cópias de produção fora do PCP e dos menus de rodapé", () => {
    const idsProducao = [
      "Mesa do Encarregado",
      "Apontamento da Produção",
      "Metas de Produção",
      "Análise da Produção",
      "Produção Modo TV",
      "Produção Rotina do Setor",
      "Serviços Avulsos da Produção",
    ];
    const baseComPcp: MenuItem[] = [
      { id: "Vendas", title: "Vendas", icon: BarChart3, subItems: [
        { id: "Monitor de Pedidos", title: "Monitor de Pedidos", url: "/monitor-pedidos", icon: BarChart3 },
      ] },
      { id: "PCP", title: "PCP", icon: BarChart3, subItems: idsProducao.map((id) => ({
        id, title: id, url: `/producao/${id}`, icon: BarChart3,
      })) },
    ];
    const duplicado: MenuCustomization = {
      version: 1,
      roots: [
        { kind: "container", id: "c-PCP", title: "PCP", children: idsProducao.map((programId) => ({ kind: "program", programId })) },
        { kind: "container", id: "c-Vendas", title: "Vendas", children: [
          { kind: "program", programId: "Monitor de Pedidos" },
          { kind: "program", programId: "Mesa do Encarregado" },
        ] },
        { kind: "program", programId: "Metas de Produção" },
      ],
      adminRoots: [
        { kind: "program", programId: "Mesa do Encarregado" },
        { kind: "program", programId: "Admin Apps" },
      ],
      userFooterRoots: [{ kind: "program", programId: "Mesa do Encarregado" }],
    };

    const effective = getEffectiveMainCustomization(baseComPcp, duplicado);
    const vendas = effective.roots.find((n) => n.kind === "container" && n.id === "c-Vendas");
    expect(vendas?.kind === "container" ? vendas.children : []).toEqual([
      { kind: "program", programId: "Monitor de Pedidos" },
    ]);
    expect(effective.roots).not.toContainEqual({ kind: "program", programId: "Metas de Produção" });
    expect(JSON.stringify(effective.roots).match(/Mesa do Encarregado/g)).toHaveLength(1);
    expect(getEffectiveMainCustomization(baseComPcp, effective)).toEqual(effective);

    localStorage.setItem("menu_customization_v1", JSON.stringify(duplicado));
    try {
      const admin = applyAdminFooterCustomization(baseComPcp);
      const usuario = applyUserFooterCustomization(baseComPcp);
      expect(JSON.stringify(admin)).not.toContain("Mesa do Encarregado");
      expect(JSON.stringify(admin)).toContain("Admin Apps");
      expect(JSON.stringify(usuario)).not.toContain("Mesa do Encarregado");
    } finally {
      localStorage.removeItem("menu_customization_v1");
    }
  });
  it("retira Agenda e Ordens integradas sem alterar a personalização salva", () => {
    const personalizado: MenuCustomization = { version: 1, roots: [
      { kind: "container", id: "c-PCP", title: "PCP", children: [
        { kind: "program", programId: "Mesa do Encarregado" },
        { kind: "program", programId: "Agenda de Produção" },
        { kind: "program", programId: "Ordens de Produção" },
      ] },
    ] };
    const resultado = getEffectiveMainCustomization(base, personalizado);
    expect(JSON.stringify(resultado.roots)).not.toContain("Agenda de Produção");
    expect(JSON.stringify(resultado.roots)).not.toContain("Ordens de Produção");
    expect(JSON.stringify(resultado.roots)).toContain("Mesa do Encarregado");
    expect(JSON.stringify(personalizado.roots)).toContain("Agenda de Produção");
  });

});