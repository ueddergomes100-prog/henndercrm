// A virada do dia comercial segue o relógio da loja, inclusive entre 21h e meia-noite.
export function crmLocalDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(date);
}
