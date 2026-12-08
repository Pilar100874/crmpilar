import { describe, expect, it } from "vitest";
import postgres from "postgres";

describe.skipIf(!process.env.DATABASE_URL)("proteção de armazenamento na gravação", () => {
  it("move porta-paletes com material mas recusa divisórias e alterações estruturais", async () => {
    const url = process.env.DATABASE_URL;
    if (!url) return;
    const sql = postgres(url, { max: 1, onnotice: () => {} });
    let conferidas = 0;
    try {
      await expect(sql.begin(async tx => {
        const [base] = await tx`select p.id produto, p.estabelecimento_id estabelecimento, u.id usuario from public.produtos p join public.usuarios u on u.estabelecimento_id=p.estabelecimento_id limit 1`;
        if (!base) throw new Error("Falta um produto e usuário interno para testar.");
        const [setor] = await tx`insert into public.estoque_setores (estabelecimento_id,nome,ruas,modulos,niveis,posicoes,criado_por) values (${base.estabelecimento},'Teste proteção '||gen_random_uuid(),1,2,3,1,${base.usuario}) returning id`;
        const locais = await tx`insert into public.estoque_localizacoes (estabelecimento_id,setor_id,rua,modulo,nivel,posicao,temporaria) values (${base.estabelecimento},${setor.id},1,1,1,1,false),(${base.estabelecimento},${setor.id},1,2,1,1,false),(${base.estabelecimento},${setor.id},1,1,1,1001,true),(${base.estabelecimento},${setor.id},1,1,1,2001,false) returning id,modulo,posicao`;
        const rack = locais.find(l => l.posicao === 1 && l.modulo === 1);
        if (!rack) throw new Error("Endereço de teste ausente.");
        await tx`insert into public.estoque_longarinas_config (estabelecimento_id,setor_id,rua,modulo,nivel,altura_cm) values (${base.estabelecimento},${setor.id},1,1,2,125)`;
        for (const l of locais.filter(l => l.posicao !== 1 || l.modulo === 1)) {
          await tx`insert into public.estoque_produto_localizacoes (estabelecimento_id,localizacao_id,produto_id,quantidade) values (${base.estabelecimento},${l.id},${base.produto},1)`;
        }
        const recusar = async (acao: (sp: postgres.TransactionSql) => Promise<unknown>) => {
          try {
            await tx.savepoint(acao);
          } catch (erro) {
            if (!(erro instanceof Error) || !/ocupado|bloquead/i.test(erro.message)) throw erro;
            conferidas++;
            return;
          }
          throw new Error("Alteração ocupada foi aceita indevidamente.");
        };
        await recusar(sp => sp`update public.estoque_setores set largura_modulo_cm=300 where id=${setor.id}`);
        await tx`update public.estoque_setores set planta_modulos='{"1:1":{"x":3,"z":0,"angulo":0},"chao:1001":{"x":1,"z":8,"angulo":0},"chao:2001":{"x":2,"z":8,"angulo":0}}'::jsonb where id=${setor.id}`;
        await tx`update public.estoque_setores set planta_modulos=jsonb_set(planta_modulos,'{1:1}','{"x":8,"z":9,"angulo":0.5}') where id=${setor.id}`;
        const [movido] = await tx`select planta_modulos from public.estoque_setores where id=${setor.id}`;
        expect(movido.planta_modulos["1:1"]).toEqual({ x: 8, z: 9, angulo: 0.5 });
        const [material] = await tx`select quantidade from public.estoque_produto_localizacoes where localizacao_id=${rack.id}`;
        expect(Number(material.quantidade)).toBe(1);
        await recusar(sp => sp`update public.estoque_setores set niveis=4 where id=${setor.id}`);
        await recusar(sp => sp`update public.estoque_setores set posicoes=2 where id=${setor.id}`);
        await recusar(sp => sp`update public.estoque_longarinas_config set altura_cm=150 where setor_id=${setor.id}`);
        await recusar(sp => sp`delete from public.estoque_longarinas_config where setor_id=${setor.id}`);
        await recusar(sp => sp`insert into public.estoque_longarinas_config (estabelecimento_id,setor_id,rua,modulo,nivel,altura_cm) values (${base.estabelecimento},${setor.id},1,1,4,190)`);
        for (const posicao of [1001,2001]) {
          const chave = `chao:${posicao}`;
          await recusar(sp => sp`update public.estoque_setores set planta_modulos=jsonb_set(planta_modulos,ARRAY[${chave}],' {"x":3,"z":0,"angulo":0}'::jsonb) where id=${setor.id}`);
        }
        await recusar(sp => sp`delete from public.estoque_localizacoes where id=${rack.id}`);
        await recusar(sp => sp`delete from public.estoque_setores where id=${setor.id}`);
        await tx`update public.estoque_setores set planta_modulos=jsonb_set(planta_modulos,'{1:2}','{"x":3,"z":0,"angulo":0}'::jsonb) where id=${setor.id}`;
        const [gravado] = await tx`select planta_modulos from public.estoque_setores where id=${setor.id}`;
        expect(gravado.planta_modulos["1:2"].x).toBe(3);
        await tx`delete from public.estoque_produto_localizacoes where localizacao_id in (select id from public.estoque_localizacoes where setor_id=${setor.id})`;
        await tx`update public.estoque_longarinas_config set altura_cm=150 where setor_id=${setor.id}`;
        const [livre] = await tx`select altura_cm from public.estoque_longarinas_config where setor_id=${setor.id}`;
        expect(livre.altura_cm).toBe(150);
        throw new Error("ROLLBACK_TESTE_CONCLUIDO");
      })).rejects.toThrow("ROLLBACK_TESTE_CONCLUIDO");
      expect(conferidas).toBe(10);
    } finally { await sql.end(); }
  }, 30000);
});