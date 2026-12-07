import "server-only";
import { SupabaseRestClient } from "./supabase/supabase-rest-client";
import { PostgresCrmDbClient } from "./postgres/postgres-crm-db-client.mjs";

type QueryValue = string | number | boolean;
export interface CrmDbClient {
  select<T>(table: string, query?: Record<string, QueryValue>): Promise<T[]>;
  selectPage<T>(table: string, query?: Record<string, QueryValue>): Promise<{ data: T[]; total: number }>;
  insert<T>(table: string, rows: unknown[], returnRepresentation?: boolean): Promise<T[]>;
  upsert<T>(table: string, rows: unknown[], conflictColumn: string): Promise<T[]>;
  update<T>(table: string, filters: Record<string, QueryValue>, values: unknown): Promise<T[]>;
  delete(table: string, filters: Record<string, QueryValue>): Promise<void>;
  deleteMany(table: string, column: string, values: Array<string | number>): Promise<void>;
  rpc<T>(name: string, args: Record<string, unknown>): Promise<T>;
}
export function createCrmDbClient(): CrmDbClient {
  return process.env.DATABASE_URL ? new PostgresCrmDbClient() : new SupabaseRestClient();
}
