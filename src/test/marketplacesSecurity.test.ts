import { createClient } from "@supabase/supabase-js";
import { expect, it } from "vitest";

it("não expõe nenhum marketplace a visitantes sem login", async () => {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Configure a conexão pública para testar o acesso anônimo.");
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await client.from("marketplaces").select("id");
  expect(error).toBeNull();
  expect(data).toEqual([]);
}, 15000);