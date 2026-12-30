// Cria as tabelas no banco de DATABASE_URL. Uso: npm run banco
import { readFile } from "node:fs/promises";
import postgres from "postgres";
if (!process.env.DATABASE_URL) throw new Error("Defina DATABASE_URL");
const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
const [{ existe }] = await sql`select to_regclass('caderno.dias') is not null as existe`;
if (existe) console.log("O banco já está criado.");
else {
  const texto = await readFile(new URL("./001_inicial.sql", import.meta.url), "utf8");
  await sql.begin((t) => t.unsafe(texto));
  console.log("Banco criado.");
}
await sql.end();
