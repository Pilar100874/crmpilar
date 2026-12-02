import {BarChart3, Boxes, Receipt, Ban, Undo2, History, Hash, ShieldCheck, Calculator, Activity, ListChecks, Scale, Server, Wallet, Package, Building2, ShoppingCart, Settings} from 'lucide-react';

/** Shared operational menu catalog; configuration groups use existing screens. */
type SubItemOperacional = {id:string; title:string; url:string; icon:typeof Settings; group?:string};
type MenuOperacional = {id:string; title:string; icon:typeof Settings; url?:string; subItems?:SubItemOperacional[]};
export const MENUS_OPERACIONAIS: MenuOperacional[] = [
  {id:'Compras', title:'Compras', url:'/compras', icon:ShoppingCart},
  {id:'Estoque', title:'Estoque', url:'/estoque', icon:Boxes},
  {id:'Faturamento', title:'Faturamento', url:'/faturamento/painel', icon:Receipt},
];

/** Configuration hubs (same layout as Configurações de Vendas); tab ids are permission keys. */
export const CONFIGS_OPERACIONAIS: Record<string, {programId:string; titulo:string; descricao:string; abas:{id:string; label:string; icon:typeof Settings}[]}> = {
  compras: {programId:'Config Compras', titulo:'Configurações de Compras', descricao:'Gerencie as condições usadas nas compras', abas:[
    {id:'condicoes', label:'Condições de Pagamento', icon:Wallet},
  ]},
  estoque: {programId:'Config Estoque', titulo:'Configurações de Estoque', descricao:'Gerencie produtos e unidades do estoque', abas:[
    {id:'produtos', label:'Produtos', icon:Package},
    {id:'unidades', label:'Unidades', icon:Building2},
  ]},
  'mais-faturamento': {programId:'Mais Faturamento', titulo:'Mais opções de Faturamento', descricao:'Notas canceladas, devoluções, eventos, auditoria, simulador, relatórios e monitor', abas:[
    {id:'canceladas', label:'Canceladas', icon:Ban},
    {id:'devolucoes', label:'Devoluções', icon:Undo2},
    {id:'eventos', label:'Eventos e Inutilização', icon:History},
    {id:'auditoria', label:'Auditoria Systax', icon:ShieldCheck},
    {id:'simulador', label:'Simulador Tributário', icon:Calculator},
    {id:'relatorios', label:'Relatórios', icon:BarChart3},
    {id:'monitor', label:'Monitor e Certificados', icon:Activity},
  ]},
  faturamento: {programId:'Config Faturamento', titulo:'Configurações de Faturamento', descricao:'Gerencie séries, operações fiscais, Systax e o emissor NF-e', abas:[
    {id:'series', label:'Séries e Numeração', icon:Hash},
    {id:'tipos-operacao', label:'Tipos de operação', icon:ListChecks},
    {id:'systax', label:'Configuração Systax', icon:Scale},
    {id:'motor-proprio', label:'Emissor NF-e próprio', icon:Server},
  ]},
};

/** Former per-item configuration programs, now tabs inside each hub. */
export const PROGRAMAS_CONFIG_ANTIGOS = ['Necessidade de Compra','Cotações de Compra','Config Compras','Config Estoque','Saldos de Estoque','Movimentações de Estoque','Importar Saldos Iniciais','Entrada de NF-e','Painel de Entradas','Distribuição DF-e','Painel de Faturamento','Nova NF-e','NF-e Emitidas','Rascunhos NF-e','Notas Rejeitadas','Mais Faturamento','Config Faturamento','Config Estab Condicoes Pagamento','Config Estab Produtos','Config Estab Unidades','Séries e Numeração','Tipos de operação','Configuração Systax','Motor próprio NF-e','Notas Canceladas','Devoluções NF-e','Eventos Fiscais','Auditoria Fiscal','Simulador Tributário','Relatórios Fiscais','Monitor Fiscal'];
