// Envia conversas simuladas, assinadas como a Meta, para o webhook do CRM.
// Uso: npm run whatsapp:simular -- [--url http://localhost:3000] [--cliente 5511999999999]
// Grava no Supabase configurado no .env.local. Para limpar:
//   delete from crm_whatsapp_numeros where phone_number_id like 'SIMULADO-%';
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  echoTextPayload,
  incomingImagePayload,
  incomingTextPayload,
  statusPayload,
} from "./fixtures/whatsapp-webhook-fixtures.mjs";

loadEnvFile(".env.local");
loadEnvFile(".env");

const args = parseArgs(process.argv.slice(2));
const baseUrl = (args.url ?? "http://localhost:3000").replace(/\/$/, "");
const webhookUrl = `${baseUrl}/api/crm/whatsapp/webhook`;
const appSecret = process.env.WHATSAPP_APP_SECRET;

if (!appSecret) {
  console.error("WHATSAPP_APP_SECRET nao configurado. Preencha o .env.local antes de simular.");
  process.exit(1);
}

const store = { phoneNumberId: "SIMULADO-0001", displayPhoneNumber: "5511300000001" };
const firstCustomer = args.cliente ?? "5511900000001";
const secondCustomer = "5511900000002";
const runId = Date.now().toString(36);
const start = Math.floor(Date.now() / 1000) - 60 * 45;
const at = (minutes) => start + minutes * 60;
const id = (suffix) => `wamid.SIMULADO.${runId}.${suffix}`;

const steps = [
  ["Cliente pergunta", incomingTextPayload(store, {
    from: firstCustomer,
    name: "Cliente Simulado",
    id: id("1"),
    text: "Boa tarde! Vocês ainda têm a ração de 15kg que eu levei mês passado?",
    timestamp: at(0),
  })],
  ["Vendedor responde pelo app", echoTextPayload(store, {
    to: firstCustomer,
    id: id("2"),
    text: "Boa tarde! Temos sim, chegou lote novo ontem. Quer que eu separe?",
    timestamp: at(4),
  })],
  ["Mensagem entregue", statusPayload(store, { id: id("2"), recipient: firstCustomer, status: "delivered", timestamp: at(4) })],
  ["Mensagem lida", statusPayload(store, { id: id("2"), recipient: firstCustomer, status: "read", timestamp: at(5) })],
  ["Cliente manda foto", incomingImagePayload(store, {
    from: firstCustomer,
    name: "Cliente Simulado",
    id: id("3"),
    caption: "Essa aqui, pode separar 2",
    timestamp: at(6),
  })],
  ["Vendedor confirma", echoTextPayload(store, {
    to: firstCustomer,
    id: id("4"),
    text: "Separado! Fica no balcão no seu nome.",
    timestamp: at(8),
  })],
  ["Outro cliente fica sem resposta", incomingTextPayload(store, {
    from: secondCustomer,
    name: "Outro Cliente",
    id: id("5"),
    text: "Oi, qual o horário de vocês no sábado?",
    timestamp: at(30),
  })],
  ["Reentrega da Meta (deve ser ignorada)", incomingTextPayload(store, {
    from: secondCustomer,
    name: "Outro Cliente",
    id: id("5"),
    text: "Oi, qual o horário de vocês no sábado?",
    timestamp: at(30),
  })],
];

console.log(`Enviando ${steps.length} eventos para ${webhookUrl}\n`);
let failures = 0;
for (const [label, payload] of steps) {
  const body = JSON.stringify(payload);
  const signature = `sha256=${createHmac("sha256", appSecret).update(body, "utf8").digest("hex")}`;
  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "content-type": "application/json", "x-hub-signature-256": signature },
      body,
    });
    const result = await response.text();
    if (!response.ok) failures += 1;
    console.log(`${response.ok ? "ok  " : "ERRO"} ${label} -> ${response.status} ${result}`);
  } catch (error) {
    failures += 1;
    console.log(`ERRO ${label} -> ${error instanceof Error ? error.message : String(error)}`);
  }
}

console.log(
  failures === 0
    ? "\nPronto. Abra o CRM em Comercial > Conversas WhatsApp."
    : `\n${failures} evento(s) falharam. Confira se o servidor esta rodando e a migracao foi aplicada.`,
);
process.exitCode = failures === 0 ? 0 : 1;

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

function loadEnvFile(path) {
  try {
    for (const line of readFileSync(path, "utf8").split(/\r?\n/u)) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)\s*$/u);
      if (!match || process.env[match[1]]?.trim()) continue;
      process.env[match[1]] = match[2].trim().replace(/^(['"])(.*)\1$/u, "$2");
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
