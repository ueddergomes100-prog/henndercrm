import pg from "pg";
import { hashPassword } from "../src/lib/password-hash.mjs";
import { loadEnvFiles } from "./lib/load-env.mjs";
import { askPassword } from "./lib/ask-password.mjs";

loadEnvFiles();
const email = process.argv[process.argv.indexOf("--email") + 1]?.trim().toLowerCase();
if (!process.argv.includes("--email") || !email?.includes("@")) throw new Error("Informe --email com o usuário existente.");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL não configurado.");
const password = await askPassword();
if (password.length < 8) throw new Error("A senha deve ter pelo menos 8 caracteres.");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
try {
  await client.connect();
  const result = await client.query("UPDATE public.crm_usuarios SET senha_hash = $1 WHERE lower(email) = $2 RETURNING id", [await hashPassword(password), email]);
  if (!result.rowCount) throw new Error("Usuário não encontrado.");
  console.log("Senha atualizada para o usuário informado.");
} finally { await client.end(); }
