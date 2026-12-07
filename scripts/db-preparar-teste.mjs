// Executado pelo dono em terminal interativo. A senha do postgres fica só em memória.
import pg from "pg";
import { randomBytes } from "node:crypto";
import { appendFile, readFile } from "node:fs/promises";
import { askPassword } from "./lib/ask-password.mjs";

const content = await readFile(".env.local", "utf8");
if (/^DATABASE_TEST_URL=/m.test(content)) throw new Error("DATABASE_TEST_URL já existe. Nada foi alterado.");
const password = await askPassword("Senha do postgres local (entrada oculta): ");
const admin = new pg.Client({ host: "localhost", port: 5432, user: "postgres", database: "postgres", password, connectionTimeoutMillis: 10000 });
try {
  await admin.connect();
  const existing = await admin.query("SELECT datname FROM pg_database WHERE datname = $1 UNION ALL SELECT rolname FROM pg_roles WHERE rolname = $1", ["henndercrm_teste"]);
  if (existing.rowCount) throw new Error("Banco ou role henndercrm_teste já existe. Nada foi substituído.");
  const testPassword = randomBytes(36).toString("base64url");
  await admin.query(`CREATE ROLE henndercrm_teste LOGIN PASSWORD '${testPassword}'`);
  await admin.query('CREATE DATABASE henndercrm_teste OWNER henndercrm_teste ENCODING \'UTF8\'');
  const testDb = new pg.Client({ host: "localhost", port: 5432, user: "postgres", database: "henndercrm_teste", password });
  try { await testDb.connect(); await testDb.query("CREATE EXTENSION IF NOT EXISTS pg_trgm"); }
  finally { await testDb.end(); }
  const url = new URL("postgresql://localhost:5432/henndercrm_teste");
  url.username = "henndercrm_teste"; url.password = testPassword;
  await appendFile(".env.local", `\n# Conexão exclusiva dos testes; não ativa o banco local em produção.\nDATABASE_TEST_URL=${url.href}\n`);
  console.log("Banco henndercrm_teste preparado. DATABASE_TEST_URL salvo somente no .env.local ignorado pelo Git.");
} catch (error) {
  console.error(error?.code === "28P01" ? "Autenticação local recusada. Nenhuma senha foi exibida." : "Não foi possível concluir a preparação; confira banco, role e extensão no pgAdmin. Nenhum item existente foi removido.");
  process.exitCode = 1;
} finally { await admin.end(); }
