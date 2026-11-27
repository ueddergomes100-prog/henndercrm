import { readFileSync } from "node:fs";

// Carrega .env.local e .env sem sobrescrever variaveis ja definidas no ambiente.
export function loadEnvFiles(paths = [".env.local", ".env"]) {
  for (const path of paths) {
    let text;
    try {
      text = readFileSync(path, "utf8");
    } catch (error) {
      if (error.code === "ENOENT") continue;
      throw error;
    }
    for (const line of text.split(/\r?\n/u)) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)\s*$/u);
      if (!match || process.env[match[1]]?.trim()) continue;
      process.env[match[1]] = match[2].trim().replace(/^(['"])(.*)\1$/u, "$2");
    }
  }
}
