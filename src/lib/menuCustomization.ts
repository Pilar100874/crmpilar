import * as LucideIcons from "lucide-react";
import type { MenuItem } from "@/components/Layout";
import { supabase } from "@/integrations/supabase/client";
import { getEstabelecimentoId } from "@/lib/estabelecimentoUtils";
import {MENUS_OPERACIONAIS, PROGRAMAS_CONFIG_ANTIGOS} from './menusOperacionais';

const KEY = "menu_customization_v1";
export const MENU_CUSTOMIZATION_EVENT = "menu-customization-changed";

const PROGRAMAS_PCP = new Set<string>([
  "Mesa do Encarregado",
  "Apontamento da Produção",
  "Metas de Produção",
  "Análise da Produção",
  "Produção Modo TV",
  "Produção Rotina do Setor",
  "Serviços Avulsos da Produção",
]);

export type CustomNode =
  | { kind: "program"; programId: string; iconName?: string }
  | { kind: "container"; id: string; title: string; iconName?: string; children: CustomNode[] };

export interface MenuCustomization {
  version: 1;
  roots: CustomNode[];
  adminRoots?: CustomNode[];
  userFooterRoots?: CustomNode[];
  systemFooterRoots?: CustomNode[];
  baseline?: {
    roots: CustomNode[];
    adminRoots: CustomNode[];
    userFooterRoots?: CustomNode[];
    systemFooterRoots?: CustomNode[];
  };
}


export type SystemAction =
  | "lock"
  | "admin"
  | "theme"
  | "logout"
  | "profile"
  | "share-screen"
  | "open-ticket"
  | "pwa-update"
  | "change-password";

// ---- Local cache (mirrors remote, used for instant sidebar render) ----
export function loadCustomization(): MenuCustomization | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.roots)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(c: MenuCustomization | null) {
  if (c) localStorage.setItem(KEY, JSON.stringify(c));
  else localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(MENU_CUSTOMIZATION_EVENT));
}

// ---- Remote sync (per estabelecimento; admin writes, everyone reads) ----
export async function fetchRemoteCustomization(): Promise<MenuCustomization | null> {
  try {
    const estId = await getEstabelecimentoId();
    if (!estId) return null;
    const { data, error } = await supabase
      .from("menu_customizacoes")
      .select("payload")
      .eq("estabelecimento_id", estId)
      .maybeSingle();
    if (error) throw error;
    const payload = (data?.payload as unknown as MenuCustomization) || null;
    if (payload && payload.version === 1 && Array.isArray(payload.roots)) {
      writeCache(payload);
      return payload;
    }
    return null;
  } catch (e) {
    console.warn("fetchRemoteCustomization failed", e);
    return null;
  }
}

export async function saveCustomization(c: MenuCustomization): Promise<void> {
  const estId = await getEstabelecimentoId();
  if (!estId) throw new Error("Estabelecimento não identificado");
  const { data: authData } = await supabase.auth.getUser();
  const { error } = await supabase
    .from("menu_customizacoes")
    .upsert(
      {
        estabelecimento_id: estId,
        payload: c as any,
        updated_by: authData.user?.id ?? null,
      },
      { onConflict: "estabelecimento_id" }
    );
  if (error) throw error;
  writeCache(c);
}

export async function clearCustomization(): Promise<void> {
  const estId = await getEstabelecimentoId();
  if (estId) {
    const { error } = await supabase
      .from("menu_customizacoes")
      .delete()
      .eq("estabelecimento_id", estId);
    if (error) throw error;
  }
  writeCache(null);
}

export interface ProgramLeaf {
  id: string;
  title: string;
  url: string;
  icon: any;
  system?: SystemAction;
  footerAdmin?: boolean;
  footerUser?: boolean;
  originContainerId?: string;
  originContainerTitle?: string;
}

// Itens do rodapé do menu que também podem ser posicionados no menu principal
export const SYSTEM_PROGRAMS: ProgramLeaf[] = [
  { id: "system-lock", title: "Travar menu", url: "#system-lock", icon: LucideIcons.Lock, system: "lock" },
  { id: "system-admin", title: "Admin", url: "/admin", icon: LucideIcons.Shield, system: "admin" },
  { id: "system-theme", title: "Modo escuro / claro", url: "#system-theme", icon: LucideIcons.Moon, system: "theme" },
  { id: "system-logout", title: "Sair", url: "#system-logout", icon: LucideIcons.LogOut, system: "logout" },
];

// Itens do menu do usuário (rodapé) — podem ser movidos para o menu principal ou para o Admin do rodapé
export const FOOTER_USER_PROGRAMS: ProgramLeaf[] = [
  { id: "user-perfil", title: "Perfil", url: "/perfil", icon: LucideIcons.User, system: "profile", footerUser: true },
  { id: "user-share-screen", title: "Compartilhar ou Ver Tela", url: "/compartilhar-tela", icon: LucideIcons.Monitor, system: "share-screen", footerUser: true },
  { id: "user-open-ticket", title: "Abrir Ticket de Suporte", url: "#action-open-ticket", icon: LucideIcons.LifeBuoy, system: "open-ticket", footerUser: true },
  { id: "user-pwa-update", title: "Atualizar Sistema (PWA)", url: "#action-pwa-update", icon: LucideIcons.RefreshCw, system: "pwa-update", footerUser: true },
  { id: "user-change-password", title: "Alterar Senha", url: "#action-change-password", icon: LucideIcons.KeyRound, system: "change-password", footerUser: true },
];

// Itens do menu Admin do rodapé — podem ser movidos para o menu principal
export const FOOTER_ADMIN_PROGRAMS: ProgramLeaf[] = [
  { id: "Admin Macros", title: "Macros", url: "/macros", icon: LucideIcons.Zap, footerAdmin: true },
  { id: "Admin Tickets", title: "Tickets de Suporte", url: "/admin/support-tickets", icon: LucideIcons.LifeBuoy, footerAdmin: true },
  { id: "Admin Apps", title: "Apps", url: "/admin/apps", icon: LucideIcons.AppWindow, footerAdmin: true },
  { id: "Admin Telas Customizadas", title: "Tela Customizada", url: "/admin/telas-customizadas", icon: LucideIcons.LayoutGrid, footerAdmin: true },
];

export function extractPrograms(base: MenuItem[]): Map<string, ProgramLeaf> {
  const map = new Map<string, ProgramLeaf>();
  for (const item of base) {
    if (item.url && !item.subItems) {
      map.set(item.id, { id: item.id, title: item.title, url: item.url, icon: item.icon });
    }
    if (item.subItems) {
      for (const s of item.subItems) {
        if (s.url) {
          map.set(s.id, {
            id: s.id,
            title: s.title,
            url: s.url,
            icon: s.icon,
            originContainerId: item.id,
            originContainerTitle: item.title,
          });
        }
      }
    }
  }
  for (const sp of SYSTEM_PROGRAMS) {
    if (!map.has(sp.id)) map.set(sp.id, sp);
  }
  for (const sp of FOOTER_USER_PROGRAMS) {
    if (!map.has(sp.id)) map.set(sp.id, { ...sp, originContainerId: "UserMenu", originContainerTitle: "Menu do usuário (rodapé)" });
  }
  for (const sp of FOOTER_ADMIN_PROGRAMS) {
    if (!map.has(sp.id)) map.set(sp.id, { ...sp, originContainerId: "Admin", originContainerTitle: "Admin (rodapé)" });
  }
  return map;
}

/** Constrói a árvore padrão do "Admin do rodapé" quando ainda não há customização. */
export function initialAdminFooterTree(): CustomNode[] {
  return FOOTER_ADMIN_PROGRAMS.map((p) => ({ kind: "program", programId: p.id } as CustomNode));
}

/** Constrói a árvore padrão do "Menu do usuário (rodapé)". */
export function initialUserFooterTree(): CustomNode[] {
  return FOOTER_USER_PROGRAMS.map((p) => ({ kind: "program", programId: p.id } as CustomNode));
}

/** Constrói a árvore padrão dos botões de sistema (rodapé): travar/tema/sair. */
export function initialSystemFooterTree(): CustomNode[] {
  return SYSTEM_PROGRAMS
    .filter((p) => p.system !== "admin") // Admin não fica na tira de sistema por padrão
    .map((p) => ({ kind: "program", programId: p.id } as CustomNode));
}

function renderTreeToMenuItems(base: MenuItem[], roots: CustomNode[]): any[] {
  const programs = extractPrograms(base);
  const IconsMap = LucideIcons as unknown as Record<string, any>;
  const nodeToItems = (nodes: CustomNode[]): any[] => {
    const out: any[] = [];
    for (const n of nodes) {
      if (n.kind === "program") {
        // Produção tem uma única casa: o PCP no menu principal.
        if (PROGRAMAS_PCP.has(n.programId)) continue;
        const p = programs.get(n.programId);
        if (p) {
          const icon = (n.iconName && IconsMap[n.iconName]) || p.icon;
          out.push({ id: p.id, title: p.title, url: p.url, icon, ...(p.system ? { system: p.system } : {}) });
        }
      } else {
        const icon = (n.iconName && IconsMap[n.iconName]) || LucideIcons.Folder;
        out.push({ id: n.id, title: migrateTitle(n.title), icon, subItems: nodeToItems(n.children) });
      }
    }
    return out;
  };
  return nodeToItems(roots);
}

/** Aplica customização ao Admin do rodapé (segunda árvore). */
export function applyAdminFooterCustomization(base: MenuItem[] = []): MenuItem[] {
  const custom = loadCustomization();
  const roots = custom?.adminRoots ?? initialAdminFooterTree();
  return renderTreeToMenuItems(base, roots);
}

/** Aplica customização ao Menu do usuário (rodapé). */
export function applyUserFooterCustomization(base: MenuItem[] = []): MenuItem[] {
  const custom = loadCustomization();
  const roots = custom?.userFooterRoots ?? initialUserFooterTree();
  return renderTreeToMenuItems(base, roots);
}

/** Aplica customização à tira de botões de sistema (travar / tema / sair). */
export function applySystemFooterCustomization(base: MenuItem[] = []): MenuItem[] {
  const custom = loadCustomization();
  const roots = custom?.systemFooterRoots ?? initialSystemFooterTree();
  return renderTreeToMenuItems(base, roots);
}



/** IDs de programas atualmente posicionados no menu principal (após customização). */
export function getPlacedProgramIds(items: MenuItem[]): Set<string> {
  const out = new Set<string>();
  for (const it of items) {
    if (it.url) out.add(it.id);
    if (it.subItems) for (const s of it.subItems) out.add(s.id);
  }
  return out;
}



export function initialFromBase(base: MenuItem[]): MenuCustomization {
  const roots: CustomNode[] = base.map((item) => {
    if (!item.subItems || item.subItems.length === 0) {
      return item.url
        ? ({ kind: "program", programId: item.id } as CustomNode)
        : ({ kind: "container", id: `c-${item.id}`, title: item.title, children: [] } as CustomNode);
    }
    const groups = new Map<string, CustomNode[]>();
    const plain: CustomNode[] = [];
    for (const s of item.subItems) {
      const node: CustomNode = { kind: "program", programId: s.id };
      if (s.group) {
        if (!groups.has(s.group)) groups.set(s.group, []);
        groups.get(s.group)?.push(node);
      } else {
        plain.push(node);
      }
    }
    const children: CustomNode[] = [...plain];
    for (const [gname, gnodes] of groups) {
      children.push({
        kind: "container",
        id: `g-${item.id}-${gname}`,
        title: gname,
        children: gnodes,
      });
    }
    return { kind: "container", id: `c-${item.id}`, title: item.title, children };
  });
  return { version: 1, roots };
}

// Migração de títulos de containers renomeados no sistema —
// a customização salva guarda o título antigo, então traduzimos aqui.
const RENAMED_CONTAINER_TITLES: Record<string, string> = {
  "Atendimento Portaria": "Portaria",
};

function migrateTitle(title: string | undefined): string | undefined {
  if (!title) return title;
  return RENAMED_CONTAINER_TITLES[title] ?? title;
}

// Grupos criados depois que o usuário já salvou uma customização:
// garantimos que existam, movendo os programas para dentro deles.
const ENFORCED_GROUPS: { id: string; title: string; iconName: string; programIds: string[] }[] = [
  {
    id: "c-PCP",
    title: "PCP",
    iconName: "Factory",
    programIds: [...PROGRAMAS_PCP],
  },
  {
    id: "c-Automacao",
    title: "Automação",
    iconName: "Home",
    programIds: [
      "Automacao Paineis",
      "Automacao Regras",
      "Automacao Estado",
      "Automacao Dispositivos",


    ],
  },
  {
    id: "c-Atendimento Portaria",
    title: "Portaria",
    iconName: "ShieldCheck",
    programIds: [
      "Transportadoras",
      "Controle de Veículos",
      "Controle de Visitantes",
      "Livro de Ocorrência",
      "Portaria",
    ],
  },
  {
    id: "c-Logística Grupo",
    title: "Logística",
    iconName: "Truck",
    programIds: [
      "Logística",
      "Manutenção",
      "Planejamento de Cargas 3D",
    ],
  },
  {
    id: "c-DP",
    title: "DP",
    iconName: "Users",
    programIds: [
      "Controle de Ponto",
      "Politicas Internas",
      "Controle de EPI",
    ],
  },
  {
    id: "c-TV",
    title: "TV",
    iconName: "Tv",
    programIds: [
      "TV Vendas",
      "TV Veículos",
      "TV Portaria",
      "TV Câmeras",
      "TV Signage",
    ],
  },
];

function migrateStructure(custom: MenuCustomization, base: MenuItem[]): MenuCustomization {
  let roots = custom.roots;
  let changed = false;
  const containersAtivos = new Set(base.map((item) => item.id));

  for (const grp of ENFORCED_GROUPS) {
    if (!containersAtivos.has(grp.id.replace(/^c-/, ""))) continue;
    const targets = new Set(grp.programIds);

    let existing: CustomNode | null = null;
    const findGroup = (nodes: CustomNode[]) => {
      for (const n of nodes) {
        if (n.kind === "container") {
          if (n.id === grp.id || migrateTitle(n.title) === grp.title) {
            existing = existing ?? n;
          }
          findGroup(n.children);
        }
      }
    };
    findGroup(roots);

    // Se o grupo já existe e já contém todos os programas, nada a fazer.
    if (existing) {
      const inside = new Set<string>();
      const walk = (n: CustomNode) => {
        if (n.kind === "program") inside.add(n.programId);
        else n.children.forEach(walk);
      };
      (existing as CustomNode & { kind: "container" }).children.forEach(walk);
      if (grp.programIds.every((p) => inside.has(p))) {
        if (grp.id !== "c-PCP") continue;

        // Mesmo com o PCP completo, uma personalização antiga pode ter
        // deixado cópias dos mesmos programas em Vendas ou em outro grupo.
        let removeu = false;
        const stripForaDoPcp = (nodes: CustomNode[], dentroDoPcp = false): CustomNode[] =>
          nodes
            .filter((n) => {
              const remover = n.kind === "program" && !dentroDoPcp && targets.has(n.programId);
              if (remover) removeu = true;
              return !remover;
            })
            .map((n) => n.kind === "container"
              ? { ...n, children: stripForaDoPcp(n.children, dentroDoPcp || n === existing) }
              : n)
            .filter((n) => {
              const vazio = n.kind === "container" && n.children.length === 0 && n !== existing && (n.id === grp.id || migrateTitle(n.title) === grp.title);
              if (vazio) removeu = true;
              return !vazio;
            });
        const semDuplicatas = stripForaDoPcp(roots);
        if (removeu) {
          changed = true;
          roots = semDuplicatas;
        }
        continue;
      }
    }

    changed = true;

    // Remove os programas alvo de qualquer lugar da árvore
    const strip = (nodes: CustomNode[]): CustomNode[] =>
      nodes
        .filter((n) => !(n.kind === "program" && targets.has(n.programId)))
        .map((n) => (n.kind === "container" ? { ...n, children: strip(n.children) } : n))
        .filter((n) => !(n.kind === "container" && n.children.length === 0 && n.id === grp.id));

    roots = strip(roots);

    const children: CustomNode[] = grp.programIds.map((programId) => ({ kind: "program", programId }));
    roots = [...roots, { kind: "container", id: grp.id, title: grp.title, iconName: grp.iconName, children }];
  }

  return changed ? { ...custom, roots } : custom;
}

/**
 * Retorna a árvore efetivamente exibida no menu principal.
 * Além das migrações estruturais, inclui programas novos que ainda não
 * existiam quando a personalização foi salva. Assim, o editor e a barra
 * lateral trabalham sempre sobre exatamente a mesma árvore.
 */
export function getEffectiveMainCustomization(
  base: MenuItem[],
  custom: MenuCustomization | null = loadCustomization()
): MenuCustomization {
  const limparIntegrados = (nodes: CustomNode[]): CustomNode[] => nodes
    .filter(n => n.kind !== "program" || !["Agenda de Produção", "Ordens de Produção"].includes(n.programId))
    .map(n => n.kind === "container" ? { ...n, children: limparIntegrados(n.children) } : n);
  const original = custom ?? initialFromBase(base);
  const source = { ...original, roots: limparIntegrados(original.roots) };
  const migrated = organizarMenusOperacionais(base, migrateStructure(source, base));
  const programs = extractPrograms(base);
  const placed = new Set<string>();

  const collectPlaced = (nodes: CustomNode[]) => {
    for (const node of nodes) {
      if (node.kind === "program") placed.add(node.programId);
      else collectPlaced(node.children);
    }
  };
  collectPlaced(migrated.roots);

  let roots = migrated.roots;
  const insertInOrigin = (nodes: CustomNode[], originId: string, originTitle: string | undefined, program: CustomNode): CustomNode[] =>
    nodes.map((node) => {
      if (node.kind !== "container") return node;
      if (node.id === `c-${originId}` || node.id === originId || node.title === originTitle) {
        placed.add(program.kind === "program" ? program.programId : program.id);
        return { ...node, children: [...node.children, program] };
      }
      return { ...node, children: insertInOrigin(node.children, originId, originTitle, program) };
    });

  const missing: CustomNode[] = [];
  for (const [id, program] of programs) {
    if (["Agenda de Produção", "Ordens de Produção"].includes(id) || program.system || program.footerAdmin || placed.has(id)) continue;
    if (program.originContainerId) {
      roots = insertInOrigin(roots, program.originContainerId, program.originContainerTitle, { kind: "program", programId: id });
      if (placed.has(id)) continue;
    }
    missing.push({ kind: "program", programId: id });
  }

  return { ...migrated, roots: [...roots, ...missing] };
}

/** Applies the requested grouping without changing saved unrelated customizations. */
function organizarMenusOperacionais(base: MenuItem[], custom: MenuCustomization): MenuCustomization {
  const ativos = MENUS_OPERACIONAIS.filter(m => base.some(b => b.id === m.id));
  if (!ativos.length) return custom;
  const antigos = new Set(PROGRAMAS_CONFIG_ANTIGOS);
  const temPrograma = (nodes: CustomNode[], id: string): boolean =>
    nodes.some(n => n.kind === 'program' ? n.programId === id : temPrograma(n.children, id));
  const temContainer = (nodes: CustomNode[], id: string): boolean =>
    nodes.some(n => n.kind === 'container' && (n.id === id || temContainer(n.children, id)));
  const temAntigo = (nodes: CustomNode[]): boolean =>
    nodes.some(n => n.kind === 'program' ? antigos.has(n.programId) : temAntigo(n.children));
  const organizado = ativos.every(menu => {
    if (!menu.subItems?.length) {
      return temPrograma(custom.roots, menu.id) && !temContainer(custom.roots, `c-${menu.id}`) && !temContainer(custom.roots, 'c-Módulo Faturamento') && !temAntigo(custom.roots);
    }
    const root = custom.roots.find(n => n.kind === 'container' && n.id === `c-${menu.id}`);
    if (root?.kind !== 'container') return false;
    return menu.subItems.every(s => s.group
      ? root.children.some(n => n.kind === 'container' && n.id === `g-${menu.id}-${s.group}` && n.children.some(c => c.kind === 'program' && c.programId === s.id))
      : root.children.some(n => n.kind === 'program' && n.programId === s.id))
      && !root.children.some(n => (n.kind === 'container' && n.id === `g-${menu.id}-Configurações`) || (n.kind === 'program' && antigos.has(n.programId)));
  });
  if (organizado) return custom;
  const ids = new Set(ativos.flatMap(m => m.subItems?.length ? m.subItems.map(s => s.id) : [m.id]));
  ids.add('Importação Fiscal XML'); // duplicate of Entrada de NF-e
  PROGRAMAS_CONFIG_ANTIGOS.forEach(id => ids.add(id));
  const containers = new Set([...ativos.flatMap(m => [m.id, `c-${m.id}`]), 'Módulo Faturamento', 'c-Módulo Faturamento']);
  const strip = (nodes: CustomNode[]): CustomNode[] => nodes.flatMap(n => {
    if (n.kind === 'program') return ids.has(n.programId) ? [] : [n];
    const children = strip(n.children);
    if (ativos.some(m => n.id.startsWith(`g-${m.id}-`)) || n.id.startsWith('g-Módulo Faturamento-')) return children;
    if (containers.has(n.id) || !children.length && ['Fiscal','c-Fiscal','Notas Fiscais de Entrada','c-Notas Fiscais de Entrada'].includes(n.id)) return children;
    return [{...n, children}];
  });
  const roots = strip(custom.roots);
  for (const menu of ativos) {
    if (!menu.subItems?.length) {
      roots.push({kind:'program',programId:menu.id});
      continue;
    }
    const children: CustomNode[] = [];
    for (const s of menu.subItems) {
      if (!s.group) { children.push({kind:'program',programId:s.id}); continue; }
      const gid = `g-${menu.id}-${s.group}`;
      let g = children.find(n => n.kind === 'container' && n.id === gid);
      if (!g) { g = {kind:'container',id:gid,title:s.group,iconName:'MoreHorizontal',children:[]}; children.push(g); }
      if (g.kind === 'container') g.children.push({kind:'program',programId:s.id});
    }
    roots.push({kind:'container',id:`c-${menu.id}`,title:menu.title,iconName:menu.id === 'Compras' ? 'ShoppingCart' : menu.id === 'Estoque' ? 'Boxes' : 'Receipt',children});
  }
  return {...custom,roots};
}

export function applyMenuCustomization(base: MenuItem[]): MenuItem[] {
  const raw = loadCustomization();
  if (!raw) return base;
  const custom = getEffectiveMainCustomization(base, raw);

  const programs = extractPrograms(base);

  const baseIconById = new Map<string, any>();
  for (const b of base) baseIconById.set(b.id, b.icon);

  const result: MenuItem[] = [];
  const IconsMap = LucideIcons as unknown as Record<string, any>;
  for (const root of custom.roots) {
    if (root.kind === "program") {
      const p = programs.get(root.programId);
      if (p) {
        const icon = (root.iconName && IconsMap[root.iconName]) || p.icon;
        result.push({ id: p.id, title: p.title, url: p.url, icon, ...(p.system ? { system: p.system } : {}) });
      }
      continue;
    }
    const subItems: any[] = [];
    const pushGroup = (nodes: CustomNode[], groupName?: string) => {
      for (const n of nodes) {
        if (n.kind === "program") {
          const p = programs.get(n.programId);
          if (p) {
            const icon = (n.iconName && IconsMap[n.iconName]) || p.icon;
            subItems.push({
              id: p.id,
              title: p.title,
              url: p.url,
              icon,
              ...(p.system ? { system: p.system } : {}),
              ...(groupName ? { group: groupName } : {}),
            });
          }
        } else {
          const nextGroup = groupName ? `${groupName} · ${n.title}` : n.title;
          pushGroup(n.children, nextGroup);
        }
      }
    };
    pushGroup(root.children);

    const baseId = root.id.startsWith("c-") ? root.id.slice(2) : root.id;
    const icon =
      (root.iconName && IconsMap[root.iconName]) ||
      baseIconById.get(baseId) ||
      (subItems[0]?.icon) ||
      LucideIcons.Folder;

    if (subItems.length === 1 && !subItems[0].group) {
      const only = subItems[0];
      result.push({
        id: only.id,
        title: migrateTitle(root.title) || only.title,
        url: only.url,
        icon: root.iconName && IconsMap[root.iconName] ? IconsMap[root.iconName] : only.icon,
        ...(only.system ? { system: only.system } : {}),
      });
    } else {
      result.push({
        id: baseId || root.id,
        title: migrateTitle(root.title),
        icon,
        subItems,
      });
    }
  }

  return result;

}
