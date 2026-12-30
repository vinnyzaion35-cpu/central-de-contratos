import postgres from "postgres";

const g = globalThis as { bancoCaderno?: postgres.Sql };
export function banco() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL não configurada");
  // prepare: false é exigido pelo pooler de transações do Supabase. Datas (1082) ficam como texto.
  return (g.bancoCaderno ??= postgres(process.env.DATABASE_URL, {
    max: 4, idle_timeout: 20, connect_timeout: 10, prepare: false,
    types: { data: { to: 1082, from: [1082], serialize: (v: string) => v, parse: (v: string) => v } },
  }) as postgres.Sql);
}
