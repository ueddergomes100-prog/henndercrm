"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  LoaderCircle,
  PackageSearch,
  Search,
  X,
} from "lucide-react";

const PAGE_SIZE = 20;

type CatalogItem = {
  id: string;
  uniplusId: number;
  code: string;
  name: string;
  stock: number | null;
  salePrice: number | null;
  inactive: boolean;
};

type CatalogResponse = {
  items: CatalogItem[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  catalogComplete: boolean;
  syncedAt: string | null;
  error?: string;
};

export default function CatalogClient() {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [page, setPage] = useState(1);
  const requestKey = `${page}:${debouncedQuery}`;
  const [requestState, setRequestState] = useState<{
    key: string;
    result: CatalogResponse | null;
    error: string;
  }>({ key: "", result: null, error: "" });
  const result = requestState.result;
  const loading = requestState.key !== requestKey;
  const error = requestState.key === requestKey ? requestState.error : "";

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(PAGE_SIZE),
      ...(debouncedQuery ? { q: debouncedQuery } : {}),
    });

    fetch(`/api/crm/catalogo?${params}`, { signal: controller.signal })
      .then(async (response) => {
        const body = (await response.json()) as CatalogResponse;
        if (!response.ok) throw new Error(body.error || "Nao foi possivel consultar o catalogo.");
        return body;
      })
      .then((response) => setRequestState({ key: requestKey, result: response, error: "" }))
      .catch((requestError: unknown) => {
        if (requestError instanceof DOMException && requestError.name === "AbortError") return;
        setRequestState((current) => ({
          key: requestKey,
          result: current.result,
          error: requestError instanceof Error ? requestError.message : "Falha ao consultar o catalogo.",
        }));
      });

    return () => controller.abort();
  }, [debouncedQuery, page, requestKey]);

  const range = useMemo(() => {
    if (!result?.total) return "0 itens";
    const from = (result.page - 1) * result.pageSize + 1;
    const to = Math.min(result.page * result.pageSize, result.total);
    return `${from}-${to} de ${result.total.toLocaleString("pt-BR")} itens`;
  }, [result]);

  return (
    <main className="min-h-screen bg-surface-2 text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/"
              aria-label="Voltar ao CRM"
              title="Voltar ao CRM"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-line text-brand transition hover:bg-brand-tint"
            >
              <ArrowLeft size={19} />
            </Link>
            <Image
              src="/brand/hennder-lockup.png"
              alt="Hennder Company"
              width={154}
              height={42}
              priority
              className="h-9 w-auto object-contain"
            />
          </div>
          <p className="truncate text-sm font-semibold text-muted">Consulta pública</p>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-8">
        <div className="flex flex-col gap-5 border-b border-line pb-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-black uppercase text-brand">Uniplus</p>
            <h1 className="mt-1 text-2xl font-black text-ink sm:text-3xl">Catálogo de estoque</h1>
            <p className="mt-2 text-sm text-muted">Estoque atual e preço de venda sincronizados.</p>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted">
            <PackageSearch size={18} className="text-brand" />
            <span className="font-semibold">{result?.total?.toLocaleString("pt-BR") ?? "-"} produtos</span>
          </div>
        </div>

        <section className="py-6" aria-label="Pesquisa do catálogo">
          <label htmlFor="catalog-search" className="sr-only">Buscar produto</label>
          <div className="relative max-w-2xl">
            <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-brand" size={20} />
            <input
              id="catalog-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="ração+20kg+quatree"
              autoComplete="off"
              className="h-12 w-full rounded-lg border border-line-2 bg-surface pl-12 pr-12 text-base font-semibold text-ink shadow-sm outline-none placeholder:font-normal placeholder:text-[#9b8fb5] focus:border-brand focus:ring-4 focus:ring-brand/15"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Limpar pesquisa"
                title="Limpar pesquisa"
                className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-brand-tint hover:text-brand"
              >
                <X size={18} />
              </button>
            )}
          </div>
        </section>

        {!result?.catalogComplete && !loading && !error && (
          <div className="mb-4 flex items-start gap-3 rounded-lg border border-warn-line bg-warn-soft p-4 text-sm text-warn">
            <CircleAlert className="mt-0.5 shrink-0" size={18} />
            <p>O catálogo completo ainda aguarda a primeira sincronização de estoque do Uniplus.</p>
          </div>
        )}

        <section className="overflow-hidden rounded-lg border border-line bg-surface shadow-sm" aria-busy={loading}>
          <div className="flex min-h-12 items-center justify-between gap-4 border-b border-line px-4">
            <p className="text-sm font-bold text-ink-2">{range}</p>
            {loading && <LoaderCircle className="animate-spin text-brand" size={19} />}
          </div>

          {error ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
              <CircleAlert size={30} className="text-lost" />
              <p className="mt-3 font-bold text-ink">Falha na consulta</p>
              <p className="mt-1 max-w-lg text-sm text-muted">{error}</p>
            </div>
          ) : !loading && result?.items.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
              <PackageSearch size={32} className="text-brand" />
              <p className="mt-3 font-bold text-ink">Nenhum produto encontrado</p>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full table-fixed border-collapse text-left text-sm">
                  <thead className="bg-surface-2 text-xs font-black uppercase text-muted">
                    <tr>
                      <th className="w-36 px-4 py-3">Código</th>
                      <th className="px-4 py-3">Produto</th>
                      <th className="w-36 px-4 py-3 text-right">Estoque</th>
                      <th className="w-44 px-4 py-3 text-right">Preço de venda</th>
                    </tr>
                  </thead>
                  <tbody className={loading ? "opacity-55" : undefined}>
                    {(result?.items ?? []).map((item) => (
                      <tr key={item.id} className="border-t border-line hover:bg-surface-2">
                        <td className="px-4 py-3 font-mono text-xs font-bold text-muted">{item.code || item.uniplusId}</td>
                        <td className="px-4 py-3 font-bold text-ink">{item.name}</td>
                        <td className="px-4 py-3 text-right font-black text-ink">{formatStock(item.stock)}</td>
                        <td className="px-4 py-3 text-right font-black text-brand">{formatPrice(item.salePrice)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className={`divide-y divide-line md:hidden ${loading ? "opacity-55" : ""}`}>
                {(result?.items ?? []).map((item) => (
                  <article key={item.id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="break-words font-bold text-ink">{item.name}</p>
                        <p className="mt-1 font-mono text-xs font-bold text-muted">{item.code || item.uniplusId}</p>
                      </div>
                      <p className="shrink-0 font-black text-brand">{formatPrice(item.salePrice)}</p>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-sm">
                      <span className="text-muted">Estoque</span>
                      <span className="font-black text-ink">{formatStock(item.stock)}</span>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}

          <footer className="flex min-h-14 items-center justify-between gap-3 border-t border-line px-4">
            <p className="text-sm font-bold text-muted">Página {result?.page ?? page} de {result?.totalPages ?? 1}</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={loading || page <= 1}
                aria-label="Página anterior"
                title="Página anterior"
                className="flex h-9 w-9 items-center justify-center rounded-md border border-line-2 text-brand transition hover:bg-brand-tint disabled:cursor-not-allowed disabled:opacity-35"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                onClick={() => setPage((current) => Math.min(result?.totalPages ?? current, current + 1))}
                disabled={loading || page >= (result?.totalPages ?? 1)}
                aria-label="Próxima página"
                title="Próxima página"
                className="flex h-9 w-9 items-center justify-center rounded-md border border-line-2 text-brand transition hover:bg-brand-tint disabled:cursor-not-allowed disabled:opacity-35"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </footer>
        </section>
      </div>
    </main>
  );
}

function formatPrice(value: number | null) {
  if (value === null) return "-";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
}

function formatStock(value: number | null) {
  if (value === null) return "-";
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 }).format(value);
}
