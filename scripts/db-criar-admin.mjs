// Cria ou redefine um administrador do login local.
// Uso: npm run db:criar-admin -- --email voce@loja.com.br --nome "Seu Nome"
// A senha e pedida no terminal (ou via CRM_ADMIN_SENHA, para automacao).
import { createInterface } from "node:readline/promises";
import pg from "pg";
import { hashPassword } from "../src/lib/password-hash.mjs";
import { loadEnvFiles } from "./lib/load-env.mjs";

loadEnvFiles();

const args = parseArgs(process.argv.slice(2));
const email = args.email?.trim().toLowerCase();
const name = args.nome?.trim() || "Administrador";

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL nao configurado. Preencha o .env.local (veja database/README.md).");
  process.exit(1);
}
if (!email || !email.includes("@")) {
  console.error('Informe o email: npm run db:criar-admin -- --email voce@loja.com.br --nome "Seu Nome"');
  process.exit(1);
}

const password = process.env.CRM_ADMIN_SENHA ?? (await askPassword());
if (password.length < 8) {
  console.error("A senha deve ter pelo menos 8 caracteres.");
  process.exit(1);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  const { rows } = await client.query(
    `insert into public.crm_usuarios (nome, email, senha_hash, perfil, ativo)
     values ($1, $2, $3, 'administrador', true)
     on conflict (email) do update
       set nome = excluded.nome,
           senha_hash = excluded.senha_hash,
           perfil = 'administrador',
           vendedor_id = null,
           ativo = true
     returning id, (xmax = 0) as criado`,
    [name, email, await hashPassword(password)],
  );
  console.log(rows[0].criado ? `Administrador ${email} criado.` : `Administrador ${email} atualizado.`);
} finally {
  await client.end();
}

async function askPassword() {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await terminal.question("Senha (minimo 8 caracteres): ")).trim();
  } finally {
    terminal.close();
  }
}

function parseArgs(values) {
  const options = {};
  for (let index = 0; index < values.length; index += 1) {
    const match = values[index].match(/^--([a-z-]+)(?:=(.*))?$/);
    if (!match) continue;
    options[match[1]] = match[2] ?? values[index + 1];
    if (match[2] === undefined) index += 1;
  }
  return options;
}
