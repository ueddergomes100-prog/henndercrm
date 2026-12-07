// Cópia de dados reais: executar pelo dono em terminal interativo.
// Nunca define DATABASE_URL no arquivo: a virada de produção pertence à etapa 4.
import { readFile, appendFile, mkdir, writeFile, access } from "node:fs/promises";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import pg from "pg";
import { loadEnvFiles } from "./lib/load-env.mjs";
import { askPassword } from "./lib/ask-password.mjs";
import { identifier } from "../src/infrastructure/postgres/query-builder.mjs";

loadEnvFiles();
const bin = "C:/Program Files/PostgreSQL/18/bin";
let stage = "pré-requisitos";
let admin;
let source;
let sourceTransaction = false;
let local;

try {
  await access(join(bin, "pg_dump.exe"));
  await access(join(bin, "pg_restore.exe"));
  const originalEnv = await readFile(".env.local", "utf8");
  if (/^\s*DATABASE_URL\s*=\s*\S+/m.test(originalEnv)) throw new Error("Produção já tem DATABASE_URL; interrompido para não trocar seu destino.");
  if (process.env.DATABASE_LOCAL_URL) throw new Error("DATABASE_LOCAL_URL já existe; confira o andamento antes de repetir a cópia.");
  if (process.argv.includes("--verificar")) {
    console.log("Ferramentas PostgreSQL 18 disponíveis; produção ainda sem DATABASE_URL.");
    for (const name of ["DATABASE_LOCAL_URL", "BACKUP_DATABASE_URL"]) console.log(`${name}: ${process.env[name] ? "presente" : "ausente"}`);
  } else {
    if (!process.stdin.isTTY) throw new Error("Execute em um terminal interativo do dono.");
    console.log("ETAPA 3: criar henndercrm, copiar dados e definir senhas locais. O Supabase será somente lido.");
    const sourceValue = process.env.BACKUP_DATABASE_URL || await askPassword("URI do Supabase Session pooler, porta 5432 (entrada oculta): ");
    const sourceUrl = new URL(sourceValue);
    if (!/^postgres(?:ql)?:$/.test(sourceUrl.protocol) || !sourceUrl.hostname.endsWith(".pooler.supabase.com") || (sourceUrl.port || "5432") !== "5432") {
      throw new Error("Use a URI do Session pooler do Supabase na porta 5432.");
    }
    const project = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
    if (decodeURIComponent(sourceUrl.username) !== `postgres.${project}`) throw new Error("A conexão informada não corresponde ao projeto do CRM.");
    const adminPassword = await askPassword("Senha do postgres LOCAL (entrada oculta, não será salva): ");
    const appPassword = await askPassword("Nova senha escolhida para o banco henndercrm (mínimo 8; entrada oculta): ");
    if (appPassword.length < 8 || /[\r\n]/.test(appPassword)) throw new Error("A nova senha deve ter pelo menos 8 caracteres, sem quebras de linha.");

    stage = "autenticação e conferência dos destinos";
    admin = new pg.Client({ host: "localhost", port: 5432, user: "postgres", database: "postgres", password: adminPassword, connectionTimeoutMillis: 15000 });
    await admin.connect();
    const existing = await admin.query("SELECT datname FROM pg_database WHERE datname=$1 UNION ALL SELECT rolname FROM pg_roles WHERE rolname=$1", ["henndercrm"]);
    if (existing.rowCount) throw new Error("Banco ou role henndercrm já existe. Nada existente foi substituído.");
    source = new pg.Client({ connectionString: sourceUrl.href, options: "-c default_transaction_read_only=on", connectionTimeoutMillis: 20000 });
    await source.connect();
    await source.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    sourceTransaction = true;
    const sourceTables = (await source.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).rows.map((row) => row.tablename);
    if (!sourceTables.includes("crm_vendas") || !sourceTables.includes("crm_usuarios")) throw new Error("A origem não contém as tabelas do CRM.");
    for (const table of sourceTables) identifier(table);
    const snapshot = (await source.query("SELECT pg_export_snapshot() AS snapshot")).rows[0].snapshot;

    stage = "criação do banco local";
    const roleSql = (await admin.query("SELECT format('CREATE ROLE henndercrm LOGIN PASSWORD %L', $1::text) AS sql", [appPassword])).rows[0].sql;
    await admin.query(roleSql);
    await admin.query("CREATE DATABASE henndercrm OWNER henndercrm ENCODING 'UTF8'");
    local = new pg.Client({ host: "localhost", port: 5432, user: "postgres", database: "henndercrm", password: adminPassword });
    await local.connect();
    await local.query("CREATE EXTENSION IF NOT EXISTS pg_trgm");
    const appUrl = new URL("postgresql://localhost:5432/henndercrm");
    appUrl.username = "henndercrm"; appUrl.password = appPassword;
    // Único arquivo permitido para segredos. O usuário postgres nunca é persistido.
    await appendFile(".env.local", `\n# Destino preparado; ativar DATABASE_URL somente na etapa 4.\nDATABASE_LOCAL_URL=${appUrl.href}\n`);
    if (!process.env.BACKUP_DATABASE_URL) await appendFile(".env.local", `BACKUP_DATABASE_URL=${sourceUrl.href}\n`);
    const appEnv = { ...process.env, DATABASE_URL: appUrl.href };
    runNode(["scripts/db-migrate.mjs"], appEnv);

    stage = "compatibilidade do schema";
    const localColumns = (await local.query("SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='public'")).rows;
    const columns = new Set(localColumns.map((row) => `${row.table_name}.${row.column_name}`));
    const sourceColumns = (await source.query("SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=ANY($1::text[])", [sourceTables])).rows;
    if (sourceColumns.some((row) => !columns.has(`${row.table_name}.${row.column_name}`))) throw new Error("Há colunas da origem ausentes no schema local. Importação não iniciada.");

    stage = "exportação somente leitura";
    await mkdir(".data", { recursive: true });
    const dump = join(".data", `supabase-dados-${new Date().toISOString().replace(/[:.]/g, "-")}.dump`);
    runTool("pg_dump.exe", ["--data-only", "--schema=public", "--format=custom", `--snapshot=${snapshot}`, `--file=${dump}`, "--no-password"], pgEnv(sourceUrl));
    stage = "restauração transacional local";
    const adminUrl = new URL(appUrl); adminUrl.username = "postgres"; adminUrl.password = adminPassword;
    runTool("pg_restore.exe", ["--data-only", "--disable-triggers", "--no-owner", "--single-transaction", "--exit-on-error", "--no-password", "--dbname=henndercrm", dump], pgEnv(adminUrl));
    await local.query("ANALYZE");

    stage = "comparação das contagens";
    const counts = [];
    for (const table of sourceTables.filter((name) => name.startsWith("crm_"))) {
      const sql = `SELECT count(*)::text AS total FROM public.${identifier(table)}`;
      const remoteCount = (await source.query(sql)).rows[0].total;
      const localCount = (await local.query(sql)).rows[0].total;
      counts.push({ tabela: table, supabase: remoteCount, local: localCount, confere: remoteCount === localCount });
    }
    console.table(counts);
    const localTables = (await local.query("SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'crm_%' ORDER BY tablename")).rows.map((row) => row.tablename);
    const extras = [];
    for (const table of localTables.filter((name) => !sourceTables.includes(name))) {
      extras.push({ tabela: table, local: (await local.query(`SELECT count(*)::text AS total FROM public.${identifier(table)}`)).rows[0].total });
    }
    const report = { etapa: 3, concluida: false, contagens: counts, tabelasAdicionaisLocais: extras, dump, copiadoEm: new Date().toISOString(), senhasDefinidas: false };
    await writeFile(".data/migracao-local-etapa3.json", JSON.stringify(report, null, 2));
    if (counts.some((row) => !row.confere)) throw new Error("As contagens não conferem. Pare e entregue o relatório ao Codex.");
    await source.query("COMMIT"); sourceTransaction = false;
    console.log("Contagens da fotografia exportada: 100% iguais. Tabelas novas locais:"); console.table(extras);

    stage = "senhas dos usuários ativos";
    const users = (await local.query("SELECT id,nome,email,perfil FROM crm_usuarios WHERE ativo=true ORDER BY perfil,nome")).rows;
    console.table(users.map(({ nome, email, perfil }) => ({ nome, email, perfil })));
    if (!users.some((user) => user.perfil === "administrador")) throw new Error("Não há administrador ativo. Peça ao Codex para preparar o cadastro.");
    let firstAdmin = true;
    for (const user of users) {
      console.log(`Definir senha local: ${user.nome} (${user.email}) — ${user.perfil}`);
      if (user.perfil === "administrador" && firstAdmin) {
        const adminUserPassword = await askPassword();
        if (adminUserPassword.length < 8) throw new Error("A senha do administrador deve ter pelo menos 8 caracteres.");
        runNode(["scripts/db-criar-admin.mjs", "--email", user.email, "--nome", user.nome], { ...appEnv, CRM_ADMIN_SENHA: adminUserPassword });
        firstAdmin = false;
      } else runNode(["scripts/db-definir-senha.mjs", "--email", user.email], appEnv, true);
    }
    report.senhasDefinidas = true; report.usuariosAtivos = users.length; report.concluida = true;
    await writeFile(".data/migracao-local-etapa3.json", JSON.stringify(report, null, 2));
    console.log("Etapa 3 concluída. Produção continua no Supabase; DATABASE_URL não foi ativada. Avise ao Codex.");
  }
} catch (error) {
  // Não imprimir Error/stack de processos que receberam credenciais no ambiente.
  console.error(`Etapa 3 interrompida em: ${stage}.`);
  if (error?.code) console.error(`Código: ${error.code}`);
  else if (error instanceof Error && !error.message.includes("://")) console.error(error.message);
  console.error("Não houve alteração de dados no Supabase nem remoção de banco/arquivo. Preserve o estado e informe ao Codex.");
  process.exitCode = 1;
} finally {
  if (sourceTransaction) await source?.query("ROLLBACK").catch(() => {});
  await source?.end().catch(() => {});
  await local?.end().catch(() => {});
  await admin?.end().catch(() => {});
}

function pgEnv(url) {
  return { ...process.env, PGHOST: url.hostname, PGPORT: url.port || "5432", PGDATABASE: url.pathname.slice(1),
    PGUSER: decodeURIComponent(url.username), PGPASSWORD: decodeURIComponent(url.password),
    PGSSLMODE: url.hostname === "localhost" ? "disable" : url.searchParams.get("sslmode") || "require",
    PGOPTIONS: url.hostname === "localhost" ? "" : "-c default_transaction_read_only=on" };
}
function runTool(tool, args, env) {
  const result = spawnSync(join(bin, tool), args, { env, encoding: "utf8", maxBuffer: 16 * 1024 * 1024, windowsHide: true });
  if (result.status !== 0) throw new Error(`${tool} não concluiu. Código ${result.status ?? result.error?.code ?? "indisponível"}.`);
  console.log(`${tool}: concluído.`);
}
function runNode(args, env, interactive = false) {
  const result = spawnSync(process.execPath, args, { env, stdio: interactive ? "inherit" : "pipe", encoding: "utf8", windowsHide: !interactive });
  if (result.status !== 0) throw new Error(`Não foi possível concluir ${args[0]}.`);
  console.log(`${args[0]}: concluído.`);
}
