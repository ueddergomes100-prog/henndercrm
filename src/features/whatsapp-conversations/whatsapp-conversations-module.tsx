"use client";

import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ExternalLink,
  Hourglass,
  MessageCircle,
  RefreshCcw,
  Search,
  Smartphone,
  UserRound,
} from "lucide-react";
import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { CrmSeller, CrmSessionUser } from "@/domain/crm/types";
import { cn } from "@/lib/utils";
import type { CustomerViewModel } from "@/services/crm-view-service";
import { linkWhatsAppNumber } from "./service";
import type {
  WhatsAppConversation,
  WhatsAppConversationFilter,
  WhatsAppMessage,
  WhatsAppNumber,
} from "./types";
import { useWhatsAppInbox, useWhatsAppThread } from "./use-whatsapp-conversations";
import { whatsAppTypeLabels } from "./webhook-parser";

type WhatsAppConversationsModuleProps = {
  sellers: CrmSeller[];
  customers: CustomerViewModel[];
  user: CrmSessionUser;
  openProfile: (customer: CustomerViewModel) => void;
};

type ModuleTab = "conversas" | "numeros";

const PAGE_SIZE = 30;
const SEARCH_DEBOUNCE_MS = 350;

// Tokens no formato dos componentes de src/components/ui, ligados a paleta global.
const conversationVisualTokens = {
  "--background": "var(--surface)",
  "--foreground": "var(--ink)",
  "--card": "var(--surface)",
  "--popover": "var(--surface)",
  "--popover-foreground": "var(--ink)",
  "--muted": "var(--surface-2)",
  "--muted-foreground": "var(--ink-muted)",
  "--border": "var(--line)",
  "--primary": "var(--brand)",
  "--secondary": "var(--ok)",
  "--accent": "var(--series-3)",
  "--destructive": "var(--lost)",
  "--ring": "var(--brand)",
} as CSSProperties;

export default function WhatsAppConversationsModule({
  sellers,
  customers,
  user,
  openProfile,
}: WhatsAppConversationsModuleProps) {
  const isSeller = user.role === "vendedor";
  const [tab, setTab] = useState<ModuleTab>("conversas");
  const [filter, setFilter] = useState<WhatsAppConversationFilter>("todas");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [sellerFilter, setSellerFilter] = useState("todos");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timeout);
  }, [searchInput]);

  const { data, loading, refreshing, error, updatedAt, refresh } = useWhatsAppInbox({
    sellerId: isSeller || sellerFilter === "todos" ? undefined : sellerFilter,
    filter,
    search,
    page,
    pageSize: PAGE_SIZE,
  });
  const { thread, loading: threadLoading, error: threadError } = useWhatsAppThread(selectedId);

  const sellersById = useMemo(() => new Map(sellers.map((seller) => [seller.id, seller])), [sellers]);
  const customersById = useMemo(
    () => new Map(customers.map((customer) => [customer.id, customer])),
    [customers],
  );
  const numbersById = useMemo(
    () => new Map((data?.numbers ?? []).map((number) => [number.id, number])),
    [data?.numbers],
  );

  const conversations = data?.conversations ?? [];
  const numbers = data?.numbers ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const linkedNumbers = numbers.filter((number) => number.sellerId).length;
  const selectedConversation =
    thread?.conversation ?? conversations.find((conversation) => conversation.id === selectedId);

  return (
    <div className="space-y-5 text-[var(--foreground)]" style={conversationVisualTokens}>
      <header className="flex flex-col gap-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="primary">WhatsApp Business</Badge>
            <Badge variant={numbers.length > 0 ? "secondary" : "muted"}>
              {numbers.length > 0 ? "Coexistência ativa" : "Aguardando conexão"}
            </Badge>
          </div>
          <h1 className="mt-3 text-2xl font-semibold sm:text-3xl">Conversas WhatsApp</h1>
          <p className="mt-1 text-sm text-[var(--muted-foreground)] sm:text-base">
            {isSeller
              ? "Suas conversas com clientes, espelhadas do WhatsApp Business do celular."
              : "Acompanhe as conversas dos vendedores com os clientes em um só lugar."}
          </p>
          <p className="mt-2 text-xs text-[var(--muted-foreground)]">
            {updatedAt ? `Atualizado às ${formatTime(updatedAt)} · atualiza sozinho a cada 20 s` : "Carregando..."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={refreshing}
          className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-sm font-medium transition-colors hover:bg-[var(--muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-50 lg:self-auto"
        >
          <RefreshCcw className={cn("size-4", refreshing && "animate-spin")} aria-hidden="true" />
          Atualizar
        </button>
      </header>

      {error ? <ErrorBanner message={error} /> : null}

      {data && !data.schemaReady ? (
        <EmptyState
          icon={AlertCircle}
          title="Banco de dados ainda não preparado"
          description="Aplique a migração 202611020001_crm_whatsapp_conversas.sql no Supabase para começar a receber as conversas."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <MetricCard
              icon={MessageCircle}
              label={filter === "aguardando" ? "Conversas filtradas" : "Conversas"}
              value={loading ? "—" : String(total)}
              detail={search ? `Busca: "${search}"` : "Clientes que falaram com a loja"}
            />
            <MetricCard
              icon={Hourglass}
              label="Aguardando resposta"
              value={loading ? "—" : String(data?.waitingTotal ?? 0)}
              detail="Cliente mandou mensagem e ainda não teve retorno"
              tone={(data?.waitingTotal ?? 0) > 0 ? "alert" : "default"}
            />
            <MetricCard
              icon={Smartphone}
              label={isSeller ? "Seus números" : "Números conectados"}
              value={loading ? "—" : String(numbers.length)}
              detail={
                isSeller
                  ? "WhatsApp Business vinculado a você"
                  : `${linkedNumbers} vinculado(s) a vendedor`
              }
            />
          </div>

          {!isSeller ? (
            <nav
              className="flex w-full gap-1 overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--muted)] p-1 sm:w-fit"
              aria-label="Seções de conversas"
            >
              {([
                { value: "conversas", label: "Conversas" },
                { value: "numeros", label: "Números da loja" },
              ] as const).map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setTab(item.value)}
                  className={cn(
                    "min-h-9 shrink-0 rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                    tab === item.value
                      ? "bg-[var(--card)] text-[var(--foreground)] shadow-sm"
                      : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          ) : null}

          {tab === "numeros" && !isSeller ? (
            <NumbersPanel
              numbers={numbers}
              sellers={sellers}
              canEdit={user.role === "administrador"}
              onLinked={() => void refresh()}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(320px,400px)_1fr]">
              <Card className={cn("flex min-h-[560px] flex-col", selectedId && "hidden lg:flex")}>
                <div className="space-y-3 border-b border-[var(--border)] p-4">
                  <div className="flex gap-1 rounded-lg bg-[var(--muted)] p-1">
                    {([
                      { value: "todas", label: "Todas" },
                      { value: "aguardando", label: `Aguardando (${data?.waitingTotal ?? 0})` },
                    ] as const).map((item) => (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => {
                          setFilter(item.value);
                          setPage(1);
                        }}
                        className={cn(
                          "min-h-8 flex-1 rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                          filter === item.value
                            ? "bg-[var(--card)] text-[var(--foreground)] shadow-sm"
                            : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
                        )}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                  <label className="relative block">
                    <span className="sr-only">Buscar conversa</span>
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted-foreground)]"
                      aria-hidden="true"
                    />
                    <input
                      value={searchInput}
                      onChange={(event) => setSearchInput(event.target.value)}
                      placeholder="Buscar por nome ou telefone"
                      className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-[var(--ring)]"
                    />
                  </label>
                  {!isSeller ? (
                    <select
                      value={sellerFilter}
                      onChange={(event) => {
                        setSellerFilter(event.target.value);
                        setPage(1);
                      }}
                      aria-label="Filtrar por vendedor"
                      className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--ring)]"
                    >
                      <option value="todos">Todos os vendedores</option>
                      {sellers
                        .filter((seller) => !seller.inactive)
                        .map((seller) => (
                          <option key={seller.id} value={seller.id}>
                            {seller.name}
                          </option>
                        ))}
                    </select>
                  ) : null}
                </div>

                <div className="flex-1 overflow-y-auto">
                  {loading ? (
                    <ListSkeleton />
                  ) : conversations.length === 0 ? (
                    <EmptyState
                      embedded
                      icon={MessageCircle}
                      title={
                        search || filter === "aguardando"
                          ? "Nenhuma conversa encontrada"
                          : "Nenhuma conversa recebida ainda"
                      }
                      description={
                        search || filter === "aguardando"
                          ? "Ajuste a busca ou os filtros."
                          : "As conversas aparecem aqui assim que os números da loja forem conectados à Meta."
                      }
                    />
                  ) : (
                    <ul className="divide-y divide-[var(--border)]">
                      {conversations.map((conversation) => (
                        <li key={conversation.id}>
                          <ConversationListItem
                            conversation={conversation}
                            sellerName={
                              isSeller ? undefined : sellersById.get(conversation.sellerId ?? "")?.name
                            }
                            selected={conversation.id === selectedId}
                            onSelect={() => setSelectedId(conversation.id)}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {totalPages > 1 ? (
                  <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] p-3 text-sm">
                    <PagerButton
                      label="Página anterior"
                      icon={ChevronLeft}
                      disabled={page <= 1}
                      onClick={() => setPage((current) => Math.max(1, current - 1))}
                    />
                    <span className="text-[var(--muted-foreground)]">
                      Página {page} de {totalPages}
                    </span>
                    <PagerButton
                      label="Próxima página"
                      icon={ChevronRight}
                      disabled={page >= totalPages}
                      onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                    />
                  </div>
                ) : null}
              </Card>

              <Card className={cn("flex min-h-[560px] flex-col", !selectedId && "hidden lg:flex")}>
                {selectedConversation ? (
                  <ConversationThread
                    conversation={selectedConversation}
                    messages={thread?.messages ?? []}
                    loading={threadLoading}
                    error={threadError}
                    sellerName={sellersById.get(selectedConversation.sellerId ?? "")?.name}
                    storeNumber={numbersById.get(selectedConversation.numberId)?.number}
                    customer={customersById.get(selectedConversation.customerId ?? "")}
                    onBack={() => setSelectedId(null)}
                    onOpenProfile={openProfile}
                  />
                ) : (
                  <EmptyState
                    embedded
                    icon={MessageCircle}
                    title="Selecione uma conversa"
                    description="Escolha uma conversa na lista para ver o histórico completo de mensagens."
                  />
                )}
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ConversationListItem({
  conversation,
  sellerName,
  selected,
  onSelect,
}: {
  conversation: WhatsAppConversation;
  sellerName?: string;
  selected: boolean;
  onSelect: () => void;
}) {
  const name = conversation.contactName || formatWaPhone(conversation.contactWaId);
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected ? "true" : undefined}
      className={cn(
        "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ring)]",
        selected ? "bg-[color-mix(in_srgb,var(--primary)_10%,transparent)]" : "hover:bg-[var(--muted)]",
      )}
    >
      <Avatar className="size-10">
        <AvatarFallback>{initials(name)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="truncate text-sm font-semibold">{name}</p>
          {conversation.lastMessageAt ? (
            <span className="shrink-0 text-[11px] text-[var(--muted-foreground)]">
              {formatListTime(conversation.lastMessageAt)}
            </span>
          ) : null}
        </div>
        <p className="mt-0.5 truncate text-xs text-[var(--muted-foreground)]">
          {conversation.lastDirection === "saida" ? "Vendedor: " : ""}
          {conversation.lastPreview || "Sem mensagens"}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {conversation.waitingSince ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--destructive)_12%,transparent)] px-2 py-0.5 text-[11px] font-medium text-[var(--destructive)]">
              <Hourglass className="size-3" aria-hidden="true" />
              Aguardando {formatAgo(conversation.waitingSince)}
            </span>
          ) : null}
          {!conversation.customerId ? <Badge>Não é cliente cadastrado</Badge> : null}
          {sellerName ? <Badge variant="primary">{sellerName}</Badge> : null}
        </div>
      </div>
    </button>
  );
}

function ConversationThread({
  conversation,
  messages,
  loading,
  error,
  sellerName,
  storeNumber,
  customer,
  onBack,
  onOpenProfile,
}: {
  conversation: WhatsAppConversation;
  messages: WhatsAppMessage[];
  loading: boolean;
  error: string;
  sellerName?: string;
  storeNumber?: string;
  customer?: CustomerViewModel;
  onBack: () => void;
  onOpenProfile: (customer: CustomerViewModel) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastMessageId = messages.at(-1)?.id;
  const name = conversation.contactName || formatWaPhone(conversation.contactWaId);

  useEffect(() => {
    const container = scrollRef.current;
    if (container) container.scrollTop = container.scrollHeight;
  }, [lastMessageId]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 border-b border-[var(--border)] p-4">
        <button
          type="button"
          onClick={onBack}
          aria-label="Voltar para a lista"
          className="grid size-9 shrink-0 place-items-center rounded-lg border border-[var(--border)] hover:bg-[var(--muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] lg:hidden"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
        </button>
        <Avatar className="size-10">
          <AvatarFallback>{initials(name)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{name}</p>
          <p className="truncate text-xs text-[var(--muted-foreground)]">
            {formatWaPhone(conversation.contactWaId)}
            {sellerName ? ` · Atendido por ${sellerName}` : ""}
            {storeNumber ? ` · Loja ${formatWaPhone(storeNumber)}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {customer ? (
            <button
              type="button"
              onClick={() => onOpenProfile(customer)}
              className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-[var(--border)] px-3 text-sm font-medium hover:bg-[var(--muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              <UserRound className="size-4" aria-hidden="true" />
              Perfil do cliente
            </button>
          ) : null}
          <a
            href={`https://wa.me/${conversation.contactWaId}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-[var(--border)] px-3 text-sm font-medium hover:bg-[var(--muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            WhatsApp
          </a>
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 space-y-2 overflow-y-auto bg-[var(--muted)] p-4" aria-live="polite">
        {loading ? (
          <p className="py-10 text-center text-sm text-[var(--muted-foreground)]">Carregando mensagens...</p>
        ) : messages.length === 0 ? (
          <p className="py-10 text-center text-sm text-[var(--muted-foreground)]">Nenhuma mensagem nesta conversa.</p>
        ) : (
          messages.map((message, index) => {
            const day = formatDay(message.sentAt);
            const showDay = index === 0 || formatDay(messages[index - 1].sentAt) !== day;
            return (
              <Fragment key={message.id}>
                {showDay ? (
                  <div className="flex justify-center py-2">
                    <span className="rounded-full bg-[var(--card)] px-3 py-1 text-[11px] font-medium text-[var(--muted-foreground)] shadow-sm">
                      {day}
                    </span>
                  </div>
                ) : null}
                <MessageBubble message={message} />
              </Fragment>
            );
          })
        )}
      </div>

      {error ? (
        <div className="border-t border-[var(--border)] px-4 py-2">
          <ErrorBanner message={error} />
        </div>
      ) : null}
      <p className="border-t border-[var(--border)] px-4 py-3 text-xs text-[var(--muted-foreground)]">
        Somente leitura. O vendedor responde pelo WhatsApp Business do celular da loja, e a resposta aparece aqui
        automaticamente.
      </p>
    </>
  );
}

function MessageBubble({ message }: { message: WhatsAppMessage }) {
  const outgoing = message.direction === "saida";
  const label = whatsAppTypeLabels[message.type];
  const mediaName = message.media?.filename;
  return (
    <div className={cn("flex", outgoing ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-xl px-3 py-2 text-sm shadow-sm sm:max-w-[70%]",
          outgoing
            ? "rounded-br-sm bg-[color-mix(in_srgb,var(--secondary)_16%,var(--card))]"
            : "rounded-bl-sm bg-[var(--card)]",
        )}
      >
        {label && message.type !== "reaction" ? (
          <p className="mb-1 text-xs font-medium text-[var(--muted-foreground)]">
            [{label}
            {mediaName ? `: ${mediaName}` : ""}]
          </p>
        ) : null}
        {message.text ? <p className="whitespace-pre-wrap break-words">{message.text}</p> : null}
        {!message.text && !label ? (
          <p className="italic text-[var(--muted-foreground)]">Mensagem sem texto</p>
        ) : null}
        <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-[var(--muted-foreground)]">
          {outgoing && message.origin === "app" ? <span>App do celular ·</span> : null}
          <span>{formatTime(message.sentAt)}</span>
          {outgoing ? <MessageStatusIcon status={message.status} error={message.error} /> : null}
        </div>
      </div>
    </div>
  );
}

function MessageStatusIcon({ status, error }: { status?: string; error?: string }) {
  if (status === "failed") {
    return (
      <span title={error ?? "Falha no envio"} className="text-[var(--destructive)]">
        <AlertCircle className="size-3" aria-label="Falha no envio" />
      </span>
    );
  }
  if (status === "read") return <CheckCheck className="size-3 text-[var(--primary)]" aria-label="Lida" />;
  if (status === "delivered") return <CheckCheck className="size-3" aria-label="Entregue" />;
  if (status === "sent") return <Check className="size-3" aria-label="Enviada" />;
  return <Clock3 className="size-3" aria-label="Pendente" />;
}

function NumbersPanel({
  numbers,
  sellers,
  canEdit,
  onLinked,
}: {
  numbers: WhatsAppNumber[];
  sellers: CrmSeller[];
  canEdit: boolean;
  onLinked: () => void;
}) {
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const activeSellers = sellers.filter((seller) => !seller.inactive);
  const sellersById = new Map(sellers.map((seller) => [seller.id, seller]));

  const handleLink = async (numberId: string, sellerId: string) => {
    setSavingId(numberId);
    setError("");
    try {
      await linkWhatsAppNumber(numberId, sellerId || null);
      onLinked();
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Não foi possível vincular o número.");
    } finally {
      setSavingId(null);
    }
  };

  if (numbers.length === 0) {
    return (
      <EmptyState
        icon={Smartphone}
        title="Nenhum número conectado"
        description="Assim que um número da loja for conectado à Meta e mandar a primeira mensagem, ele aparece aqui para ser vinculado ao vendedor responsável."
      />
    );
  }

  return (
    <Card>
      <CardContent className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Números da loja</h2>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Vincule cada número ao vendedor que usa o celular. As conversas do número passam a aparecer na carteira
            dele.
          </p>
        </div>
        {error ? <ErrorBanner message={error} /> : null}
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Número</TableHead>
              <TableHead>Vendedor responsável</TableHead>
              <TableHead>Última atividade</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {numbers.map((number) => (
              <TableRow key={number.id}>
                <TableCell>
                  <p className="font-medium">{formatWaPhone(number.number) || number.phoneNumberId}</p>
                  {number.displayName ? (
                    <p className="text-xs text-[var(--muted-foreground)]">{number.displayName}</p>
                  ) : null}
                </TableCell>
                <TableCell>
                  {canEdit ? (
                    <select
                      value={number.sellerId ?? ""}
                      disabled={savingId === number.id}
                      onChange={(event) => void handleLink(number.id, event.target.value)}
                      aria-label={`Vendedor do número ${formatWaPhone(number.number)}`}
                      className="h-9 w-full min-w-48 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--ring)] disabled:opacity-50"
                    >
                      <option value="">Sem vendedor</option>
                      {activeSellers.map((seller) => (
                        <option key={seller.id} value={seller.id}>
                          {seller.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span>{sellersById.get(number.sellerId ?? "")?.name ?? "Sem vendedor"}</span>
                  )}
                </TableCell>
                <TableCell className="text-sm text-[var(--muted-foreground)]">
                  {number.lastEventAt ? formatAgo(number.lastEventAt) : "—"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function MetricCard({
  icon: Icon,
  label,
  value,
  detail,
  tone = "default",
}: {
  icon: typeof MessageCircle;
  label: string;
  value: string;
  detail: string;
  tone?: "default" | "alert";
}) {
  return (
    <Card>
      <CardContent className="flex h-full min-h-32 flex-col justify-between">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm font-medium text-[var(--muted-foreground)]">{label}</p>
          <span
            className={cn(
              "grid size-9 shrink-0 place-items-center rounded-lg bg-[var(--muted)]",
              tone === "alert" ? "text-[var(--destructive)]" : "text-[var(--primary)]",
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
          </span>
        </div>
        <div className="mt-3">
          <p className={cn("text-2xl font-semibold", tone === "alert" && "text-[var(--destructive)]")}>{value}</p>
          <p className="mt-1 text-xs text-[var(--muted-foreground)]">{detail}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function PagerButton({
  label,
  icon: Icon,
  disabled,
  onClick,
}: {
  label: string;
  icon: typeof ChevronLeft;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="grid size-9 place-items-center rounded-lg border border-[var(--border)] hover:bg-[var(--muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-40"
    >
      <Icon className="size-4" aria-hidden="true" />
    </button>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
  embedded = false,
}: {
  icon: typeof MessageCircle;
  title: string;
  description: string;
  embedded?: boolean;
}) {
  const content = (
    <div className="flex min-h-64 flex-1 flex-col items-center justify-center px-5 py-10 text-center">
      <span className="grid size-12 place-items-center rounded-xl bg-[var(--muted)] text-[var(--primary)]">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <h3 className="mt-4 font-semibold">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[var(--muted-foreground)]">{description}</p>
    </div>
  );
  return embedded ? content : <Card>{content}</Card>;
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-[color-mix(in_srgb,var(--destructive)_35%,transparent)] bg-[color-mix(in_srgb,var(--destructive)_8%,transparent)] px-3 py-2 text-sm text-[var(--destructive)]"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-3 p-4" aria-label="Carregando conversas">
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="flex items-center gap-3">
          <div className="size-10 animate-pulse rounded-full bg-[var(--muted)]" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-1/2 animate-pulse rounded bg-[var(--muted)]" />
            <div className="h-3 w-3/4 animate-pulse rounded bg-[var(--muted)]" />
          </div>
        </div>
      ))}
    </div>
  );
}

function formatWaPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  const national = digits.length >= 12 && digits.startsWith("55") ? digits.slice(2) : digits;
  if (national.length === 11) return `(${national.slice(0, 2)}) ${national.slice(2, 7)}-${national.slice(7)}`;
  if (national.length === 10) return `(${national.slice(0, 2)}) ${national.slice(2, 6)}-${national.slice(6)}`;
  return digits ? `+${digits}` : "";
}

function initials(name: string) {
  const letters = name
    .replace(/[^\p{L}\s]/gu, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase());
  return letters.length > 0 ? letters.join("") : "#";
}

function formatTime(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

function formatDay(iso: string) {
  const date = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Hoje";
  if (date.toDateString() === yesterday.toDateString()) return "Ontem";
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "long", year: "numeric" }).format(date);
}

function formatListTime(iso: string) {
  const date = new Date(iso);
  if (date.toDateString() === new Date().toDateString()) return formatTime(iso);
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" }).format(date);
}

function formatElapsed(iso: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return "agora";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  return `${days} ${days === 1 ? "dia" : "dias"}`;
}

function formatAgo(iso: string) {
  const elapsed = formatElapsed(iso);
  return elapsed === "agora" ? "agora" : `há ${elapsed}`;
}
