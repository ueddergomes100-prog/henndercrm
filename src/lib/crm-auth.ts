import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import type { CrmSessionUser } from "@/domain/crm/types";
import { createCrmDbClient } from "@/infrastructure/crm-db-client";
import { verifyPassword } from "./password-hash.mjs";

export const CRM_SESSION_COOKIE = "henndercrm_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12;

type DemoUser = CrmSessionUser & { password: string };

const fallbackDemoUsers: DemoUser[] = [
  {
    id: "demo-admin",
    name: "Administrador",
    email: "admin@henndercrm.local",
    password: "Admin@123",
    role: "administrador",
  },
  {
    id: "demo-supervisor",
    name: "Patricia Alves",
    email: "supervisor@henndercrm.local",
    password: "Supervisor@123",
    role: "supervisor",
  },
  {
    id: "demo-seller",
    name: "Daniel Bahia",
    email: "vendedor@henndercrm.local",
    password: "Vendedor@123",
    role: "vendedor",
    sellerId: "00000000-0000-4000-8000-0000a5c4bb4e",
  },
];

type SessionPayload = CrmSessionUser & { expiresAt: number };

type SupabasePasswordAuthResponse = {
  access_token?: string;
  user?: {
    id?: string;
    email?: string;
  };
};

type CrmUserProfileRow = {
  id: string;
  nome: string;
  email: string;
  perfil: string;
  vendedor_id: string | null;
  ativo: boolean;
  mensagem_whatsapp?: string | null;
};

export async function authenticateCrmUser(
  email: string,
  password: string,
): Promise<CrmSessionUser | null> {
  if (process.env.DATABASE_URL) {
    const db = createCrmDbClient();
    const [profile] = await db.select<CrmUserProfileRow & { senha_hash: string | null }>("crm_usuarios", {
      select: "id,nome,email,perfil,vendedor_id,ativo,mensagem_whatsapp,senha_hash",
      email: `eq.${email.trim().toLowerCase()}`, ativo: "eq.true", limit: 1,
    });
    if (!profile || !isCrmUserRole(profile.perfil) || !await verifyPassword(password, profile.senha_hash)) return null;
    await db.update("crm_usuarios", { id: profile.id }, { ultimo_login_em: new Date().toISOString() });
    return { id: profile.id, name: profile.nome, email: profile.email, role: profile.perfil,
      sellerId: profile.vendedor_id ?? undefined, whatsAppMessage: profile.mensagem_whatsapp?.trim() || undefined };
  }
  if (isSupabaseAuthConfigured()) {
    return authenticateSupabaseUser(email, password);
  }

  return authenticateDemoUser(email, password);
}

export function authenticateDemoUser(email: string, password: string): CrmSessionUser | null {
  const demoUsers = resolveAuthUsers();
  const user = demoUsers.find((candidate) => candidate.email === email.trim().toLowerCase());
  if (!user || !safeEqual(user.password, password)) return null;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    sellerId: user.sellerId,
  };
}

async function authenticateSupabaseUser(
  email: string,
  password: string,
): Promise<CrmSessionUser | null> {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const apiKey = getSupabaseClientApiKey();
  if (!baseUrl || !apiKey) return null;

  const normalizedEmail = email.trim().toLowerCase();
  const authUrl = new URL("/auth/v1/token", baseUrl);
  authUrl.searchParams.set("grant_type", "password");

  const authResponse = await fetch(authUrl, {
    method: "POST",
    headers: supabaseHeaders(apiKey),
    body: JSON.stringify({
      email: normalizedEmail,
      password,
    }),
    cache: "no-store",
  });

  if (!authResponse.ok) return null;

  const authResult = (await authResponse.json()) as SupabasePasswordAuthResponse;
  const authUserId = authResult.user?.id;
  const accessToken = authResult.access_token;
  if (!authUserId || !accessToken) return null;

  const [profile] = await fetchCrmUserProfile(
    baseUrl,
    apiKey,
    accessToken,
    authUserId,
  );
  if (!profile || !isCrmUserRole(profile.perfil)) return null;

  return {
    id: profile.id,
    name: profile.nome,
    email: profile.email,
    role: profile.perfil,
    sellerId: profile.vendedor_id ?? undefined,
    whatsAppMessage: profile.mensagem_whatsapp?.trim() || undefined,
  };
}

async function fetchCrmUserProfile(
  baseUrl: string,
  apiKey: string,
  accessToken: string,
  authUserId: string,
) {
  const selectOptions = [
    "id,nome,email,perfil,vendedor_id,ativo,mensagem_whatsapp",
    "id,nome,email,perfil,vendedor_id,ativo",
  ];

  for (const select of selectOptions) {
    const profileUrl = new URL("/rest/v1/crm_usuarios", baseUrl);
    profileUrl.searchParams.set("select", select);
    profileUrl.searchParams.set("auth_user_id", `eq.${authUserId}`);
    profileUrl.searchParams.set("ativo", "eq.true");
    profileUrl.searchParams.set("limit", "1");

    const response = await fetch(profileUrl, {
      headers: supabaseHeaders(apiKey, accessToken),
      cache: "no-store",
    });
    if (response.ok) return (await response.json()) as CrmUserProfileRow[];
  }

  return [];
}

function isSupabaseAuthConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && getSupabaseClientApiKey());
}

function getSupabaseClientApiKey() {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

function supabaseHeaders(apiKey: string, accessToken = apiKey) {
  return {
    apikey: apiKey,
    ...(accessToken !== apiKey ? { authorization: `Bearer ${accessToken}` } : {}),
    "content-type": "application/json",
  };
}

function isCrmUserRole(value: string): value is CrmSessionUser["role"] {
  return value === "administrador" || value === "supervisor" || value === "vendedor";
}

function resolveAuthUsers() {
  const configuredUsers = [
    authUserFromEnv("CRM_ADMIN", "demo-admin", "Administrador", "administrador"),
    authUserFromEnv("CRM_SUPERVISOR", "demo-supervisor", "Supervisor", "supervisor"),
    authUserFromEnv("CRM_SELLER", "demo-seller", "Vendedor", "vendedor"),
  ].filter((user): user is DemoUser => Boolean(user));

  if (configuredUsers.length > 0) return configuredUsers;
  if (process.env.NODE_ENV === "production") return [];
  return fallbackDemoUsers;
}

function authUserFromEnv(
  prefix: string,
  id: string,
  defaultName: string,
  role: CrmSessionUser["role"],
): DemoUser | null {
  const email = process.env[`${prefix}_EMAIL`]?.trim().toLowerCase();
  const password = process.env[`${prefix}_PASSWORD`]?.trim();
  if (!email || !password) return null;

  return {
    id,
    name: process.env[`${prefix}_NAME`]?.trim() || defaultName,
    email,
    password,
    role,
    sellerId: process.env[`${prefix}_SELLER_ID`]?.trim() || undefined,
  };
}

export function createSessionToken(user: CrmSessionUser) {
  // A mensagem do WhatsApp fica fora do cookie: com ate 1.500 caracteres e emojis
  // ela estoura o limite de ~4 KB. Ela e lida do banco em loadCrmUserWhatsAppMessage.
  const { whatsAppMessage: _omitida, ...sessionUser } = user;
  void _omitida;
  const payload: SessionPayload = {
    ...sessionUser,
    expiresAt: Date.now() + SESSION_TTL_SECONDS * 1000,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = sign(encodedPayload);
  return `${encodedPayload}.${signature}`;
}

export function readSessionToken(token?: string): CrmSessionUser | null {
  if (!token) return null;
  const [encodedPayload, signature] = token.split(".");
  if (!encodedPayload || !signature || !safeEqual(sign(encodedPayload), signature)) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    ) as SessionPayload;
    if (payload.expiresAt <= Date.now()) return null;
    return {
      id: payload.id,
      name: payload.name,
      email: payload.email,
      role: payload.role,
      sellerId: payload.sellerId,
    };
  } catch {
    return null;
  }
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Mensagem automatica do WhatsApp salva em crm_usuarios. Sem Supabase ou para
// os usuarios de demonstracao (id nao e uuid) devolve undefined e vale o padrao.
export async function loadCrmUserWhatsAppMessage(userId: string): Promise<string | undefined> {
  if (process.env.DATABASE_URL) {
    if (!UUID_PATTERN.test(userId)) return undefined;
    const [row] = await createCrmDbClient().select<{ mensagem_whatsapp: string | null }>("crm_usuarios", {
      select: "mensagem_whatsapp", id: `eq.${userId}`, ativo: "eq.true", limit: 1,
    });
    return row?.mensagem_whatsapp?.trim() || undefined;
  }
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!baseUrl || !secretKey || !UUID_PATTERN.test(userId)) return undefined;

  try {
    const url = new URL("/rest/v1/crm_usuarios", baseUrl);
    url.searchParams.set("select", "mensagem_whatsapp");
    url.searchParams.set("id", `eq.${userId}`);
    url.searchParams.set("limit", "1");
    const response = await fetch(url, {
      headers: {
        apikey: secretKey,
        ...(secretKey.split(".").length === 3 ? { authorization: `Bearer ${secretKey}` } : {}),
      },
      cache: "no-store",
    });
    if (!response.ok) return undefined;
    const [row] = (await response.json()) as Array<{ mensagem_whatsapp: string | null }>;
    return row?.mensagem_whatsapp?.trim() || undefined;
  } catch {
    return undefined;
  }
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.CRM_COOKIE_SECURE === "true",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}

function sign(value: string) {
  const secret =
    process.env.CRM_SESSION_SECRET ?? "henndercrm-local-development-secret-change-me";
  return createHmac("sha256", secret).update(value).digest("base64url");
}

function safeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
}
