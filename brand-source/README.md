# Identidade visual — Hennder Company

Arquivos oficiais da marca e as cores derivadas deles. Esta pasta é a **fonte**;
o que a aplicação consome de verdade está em `public/brand/`.

## Cores da marca (identidade "Verde Shopping Rural", desde 25/11/2026)

O CRM usa as cores da loja Shopping Rural, escolhidas entre três modelos no estilo
desktop-10 aprovado no Hennder ERP (`design-modelos/dashboard-paletas.html`):

| Papel | Hex | Onde aparece |
| --- | --- | --- |
| Verde-pasto (marca e ação) | `#00783d` | "DER", metade direita do símbolo, botões |
| Verde-escuro | `#003b20` | faixas de destaque, menu do login |
| Amarelo-brinco | `#ffe500` | só destaque: item ativo, foco, contadores |
| Grafite | `#252935` | "HENN", metade esquerda do símbolo |

Regra de ouro: o amarelo-brinco é usado com parcimônia. O resto é verde e cinza
galvanizado (`#f1f5ef`). Todos os tokens da interface (claro e escuro) estão em
`src/app/globals.css`; a paleta dos gráficos, validada, em `paleta-dados.md`.

A logo foi recolorida do roxo `#7a35e8` original por `recolorir-logo-verde.py`.
Os arquivos roxos originais ficam em `original-roxo/`. Os `.svg` desta pasta
continuam roxos (são a arte-fonte oficial).

## Arquivos fonte (esta pasta)

| Arquivo | Conteúdo |
| --- | --- |
| `hennder-company-simbolo.svg` | Só o símbolo (H/N cruzados) |
| `hennder-company-tema-light.svg` | Lockup horizontal, texto grafite — para fundo claro |
| `hennder-company-tema-dark.svg` | Lockup horizontal, texto branco — para fundo escuro |
| `hennder-company-icone.svg` | Ícone de app (quadrado arredondado) |

Atenção: apesar da extensão `.svg`, **não são vetores**. Cada arquivo é um PNG em
base64 embutido, com um segundo PNG servindo de máscara de transparência via
`feColorMatrix`. Por isso pesam 300–750 KB e não podem ser recoloridos por CSS.

## Assets usados pela aplicação (`public/brand/`)

Gerados a partir dos fontes acima: máscara aplicada, recorte justo e
redimensionamento. São PNGs com transparência real.

| Arquivo | Uso |
| --- | --- |
| `hennder-lockup-light.png` | Lockup branco + verde — tema escuro |
| `hennder-lockup.png` | Lockup grafite + verde — tema claro (login, catálogo) |
| `hennder-symbol-light.png` | Símbolo branco + verde — tema escuro |
| `hennder-symbol.png` | Símbolo grafite + verde — tema claro (menu lateral) |

Para regerar depois de trocar a arte oficial, o caminho é: extrair os dois PNGs
embutidos do `.svg`, compor RGB do primeiro com a luminância do segundo como
alfa, recortar na bounding box e exportar. A variante clara sai da escura
mapeando os pixels de baixa saturação para branco e preservando os cromáticos.
