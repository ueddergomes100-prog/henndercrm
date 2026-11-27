// Aplica as migracoes de database/migrations no PostgreSQL de DATABASE_URL.
// Cada arquivo roda numa transacao e fica registrado em crm_migracoes.
// Uso: npm run db:migrar            (aplica as pendentes)
//      npm run db:migrar -- --status (so lista)
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import pg from "pg";
import { loadEnvFiles } from "./lib/load-env.mjs";

loadEnvFiles();

const MIGRATIONS_DIR = resolve("database", "migrations");
const statusOnly = process.argv.includes("--status");

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL nao configurado. Preencha o .env.local (veja database/README.md).");
  process.exit(1);
}

const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();

try {
  await client.query(`
    create table if not exists public.crm_migracoes (
      nome text primary key,
      aplicada_em timestamptz not null default now()
    )
  `);

  const { rows } = await client.query("select nome from public.crm_migracoes");
  const applied = new Set(rows.map((row) => row.nome));
  const files = readdirSync(MIGRATIONS_DIR).filter((file) => file.endsWith(".sql")).sort();
  const pending = files.filter((file) => !applied.has(file));

  for (const file of files) {
    console.log(`${applied.has(file) ? "aplicada " : "pendente "} ${file}`);
  }
  if (statusOnly || pending.length === 0) {
    console.log(pending.length === 0 ? "\nBanco atualizado." : `\n${pending.length} pendente(s).`);
    process.exit(0);
  }

  console.log("");
  for (const file of pending) {
    const sql = readFileSync(join(MIGRATIONS_DIR, file), "utf8");
    try {
      await client.query("begin");
      await client.query(sql);
      await client.query("insert into public.crm_migracoes (nome) values ($1)", [file]);
      await client.query("commit");
      console.log(`ok   ${file}`);
    } catch (error) {
      await client.query("rollback");
      console.error(`ERRO ${file}: ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
      break;
    }
  }
} finally {
  await client.end();
}
