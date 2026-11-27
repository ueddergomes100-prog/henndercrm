// Backup diario do banco do CRM (Supabase hoje, PostgreSQL local depois).
// O plano gratuito do Supabase nao tem backup automatico: esta rotina cobre isso.
//
// Uso: npm run backup:banco
// Configuracao no .env.local do PC que roda o backup (nunca no GitHub):
//   BACKUP_DATABASE_URL  string de conexao do banco (no Supabase: Connect > Session pooler)
//   BACKUP_DIR           pasta dos arquivos (padrao: OneDrive\Backups Hennder CRM)
//   BACKUP_KEEP_DAYS     quantos dias manter (padrao: 30)
//   PG_DUMP_PATH         caminho do pg_dump.exe, se nao for achado sozinho
//
// Gera henndercrm-AAAA-MM-DD.dump (formato custom do pg_dump, so o esquema public:
// todas as tabelas crm_*. Senhas do Supabase Auth NAO entram).
// Restaurar num banco vazio:
//   1) create extension if not exists pg_trgm;   (o indice de busca do catalogo usa)
//   2) pg_restore --no-owner -d <banco> <arquivo>.dump
//   O aviso "schema public already exists" pode ser ignorado.
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, renameSync, statSync, unlinkSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { loadEnvFiles } from "./lib/load-env.mjs";

loadEnvFiles();
const run = promisify(execFile);

const databaseUrl = process.env.BACKUP_DATABASE_URL;
if (!databaseUrl) {
  console.error("BACKUP_DATABASE_URL nao configurado no .env.local (veja o topo deste arquivo).");
  process.exit(1);
}

const keepDays = Math.max(1, Number.parseInt(process.env.BACKUP_KEEP_DAYS ?? "30", 10) || 30);
const backupDir = process.env.BACKUP_DIR || defaultBackupDir();
mkdirSync(backupDir, { recursive: true });

const today = new Date().toISOString().slice(0, 10);
const target = join(backupDir, `henndercrm-${today}.dump`);
const pgDump = findPgDump();

// Escreve num arquivo parcial e so troca pelo do dia se der certo: um backup que
// falha nunca pode zerar o backup bom que ja existe.
const partial = `${target}.parcial`;
const startedAt = Date.now();
try {
  // A URL vai como argumento do processo filho, nunca para o log.
  await run(pgDump, ["--format=custom", "--no-owner", "--no-privileges", "--schema=public", `--file=${partial}`, databaseUrl], {
    maxBuffer: 16 * 1024 * 1024,
  });
  renameSync(partial, target);
} catch (error) {
  if (existsSync(partial)) unlinkSync(partial);
  const detail = String(error?.stderr || error?.message || error).replaceAll(databaseUrl, "<BACKUP_DATABASE_URL>");
  console.error(`Backup falhou: ${detail.trim()}`);
  process.exit(1);
}

const sizeMb = (statSync(target).size / 1024 / 1024).toFixed(2);
console.log(`Backup ok: ${target} (${sizeMb} MB em ${((Date.now() - startedAt) / 1000).toFixed(1)} s)`);

// Retencao: apaga so os arquivos desta rotina mais antigos que BACKUP_KEEP_DAYS.
const limit = Date.now() - keepDays * 86_400_000;
for (const name of readdirSync(backupDir)) {
  const match = name.match(/^henndercrm-(\d{4}-\d{2}-\d{2})\.dump$/);
  if (match && new Date(`${match[1]}T00:00:00Z`).getTime() < limit) {
    unlinkSync(join(backupDir, name));
    console.log(`Removido backup antigo: ${name}`);
  }
}

function defaultBackupDir() {
  const oneDrive = process.env.OneDrive || join(homedir(), "OneDrive");
  return existsSync(oneDrive) ? join(oneDrive, "Backups Hennder CRM") : join(process.cwd(), ".data", "backups");
}

// pg_dump mais novo instalado (versao nova faz backup de servidor mais antigo).
function findPgDump() {
  if (process.env.PG_DUMP_PATH) return process.env.PG_DUMP_PATH;
  const base = "C:\\Program Files\\PostgreSQL";
  if (existsSync(base)) {
    const versions = readdirSync(base)
      .filter((name) => /^\d+$/.test(name) && existsSync(join(base, name, "bin", "pg_dump.exe")))
      .sort((a, b) => Number(b) - Number(a));
    if (versions[0]) return join(base, versions[0], "bin", "pg_dump.exe");
  }
  return "pg_dump";
}
