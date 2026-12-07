import { Writable } from "node:stream";
import { createInterface } from "node:readline/promises";

export async function askPassword(prompt = "Senha (mínimo 8 caracteres): ") {
  if (!process.stdin.isTTY) throw new Error("Digite a senha em um terminal interativo.");
  const muted = new Writable({ write(_chunk, _encoding, callback) { callback(); } });
  const terminal = createInterface({ input: process.stdin, output: muted, terminal: true });
  process.stdout.write(prompt);
  try { return await terminal.question(""); }
  finally { terminal.close(); process.stdout.write("\n"); }
}
