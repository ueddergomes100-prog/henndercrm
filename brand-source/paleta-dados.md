# Paleta de dados — Hennder CRM (Verde Shopping Rural)

Instância da marca do método `dataviz`, refeita em 25/11/2026 quando a identidade
passou do roxo Hennder para o verde Shopping Rural. **Nenhum valor aqui foi escolhido
no olho**: a ordem dos slots saiu de uma enumeração das 5.040 permutações possíveis
com o slot 1 travado no verde da marca, e cada número abaixo foi medido por
`scripts/validate_palette.js` do método.

Superfícies de referência: claro `#ffffff`, escuro `#0d1f15`.

## Categórica (identidade da série)

Ordem fixa, atribuída em sequência, **nunca ciclada**. A mesma ordem vale nos dois
modos — só os steps mudam, para que uma série não troque de cor quando o usuário
alterna o tema.

| Slot | Família | Claro | Escuro |
| --- | --- | --- | --- |
| 1 | verde (marca) | `#00783d` | `#0f8a47` |
| 2 | violeta | `#7a35e8` | `#8a53ee` |
| 3 | magenta | `#e87ba4` | `#d55181` |
| 4 | amarelo | `#eda100` | `#c98500` |
| 5 | ciano | `#1a93b8` | `#2aa3c9` |
| 6 | laranja | `#eb6834` | `#d95926` |
| 7 | azul | `#2a78d6` | `#3987e5` |
| 8 | vermelho | `#e34948` | `#e66767` |

Medições (ΔE em OKLab ×100):

| | Claro | Escuro |
| --- | --- | --- |
| Pior par adjacente sob daltonismo | 16,3 (alvo ≥ 8) | 13,2 |
| Pior par adjacente, visão normal | 19,6 (piso ≥ 15) | 19,3 |
| Contraste vs superfície | relief (2 slots) | todos ≥ 3:1 |

**Por que esta ordem.** Verde contra vermelho e laranja é o par mais fraco sob
protanopia (ΔE 2,0 e 6,4), então nunca podem ser vizinhos; o turquesa da paleta
anterior saiu por ser "outro verde" (ΔE 3,4 no escuro) e deu lugar ao ciano. O
verde do escuro é `#0f8a47`: verdes mais claros colidiam com amarelo e magenta.

### Limite de séries em formas *all-pairs*

Dispersão, bolha, mapa e small-multiples deixam qualquer par encostar. Aqui valem
os **4 primeiros slots** no claro (ΔE 16,3 sob daltonismo, 19,6 visão normal) e os
**3 primeiros** no escuro (8,4 / 22,0). Com mais séries nessas formas, agrupe o
excedente em "Outros" ou facete — não estique a paleta.

### Regra de relief no modo claro

Dois slots ficam abaixo de 3:1 sobre branco: magenta (2,69) e amarelo (2,17). Isso
**obriga** rótulo direto visível ou visão de tabela onde eles aparecem. Os gráficos
atuais já trazem legenda com rótulo (`ChartLegend`, lista abaixo da rosca, tooltip).

## Sequencial (magnitude) — verde da marca

Matiz OKLCH 152,7° (a do `#00783d`), croma limitado a 0,135 para não virar neon,
luminosidade em passos iguais de 0,08:

| Step | Hex | Step | Hex |
| --- | --- | --- | --- |
| 100 | `#6dd08d` | 500 | `#016a35` |
| 200 | `#52b675` | 600 | `#035027` |
| 300 | `#369d5d` | 700 | `#01381a` |
| 400 | `#108446` | | |

**Ordinal** (etapas, faixas, tiers): `200–600` no claro e `100–500` no escuro, os
dois validados com `--ordinal` (luminosidade monotônica, saltos ≥ 0,06, ponta clara
acima de 2:1 contra a superfície).

## Status (fixo — nunca tematizado)

Reservado. Nunca vira "série N". Sempre acompanhado de ícone + rótulo. Na interface
os chips de status usam os tokens `--ok`, `--warn`, `--risk`, `--lost` e `--info`
(texto, fundo e borda por tema, em `src/app/globals.css`).

| Papel | Hex (gráfico) |
| --- | --- |
| good | `#1d8a4c` |
| warning | `#e0a000` |
| serious | `#e8743f` |
| critical | `#d03b3b` |

## Tinta e cromo

| Papel | Claro | Escuro |
| --- | --- | --- |
| Ink primário | `#0f1f17` | `#eef5ef` |
| Ink secundário | `#33453a` | `#c3d3c7` |
| Ink mudo (eixo/rótulo) | `#4f6356` | `#9db3a3` |
| Grade | `#e6ede3` | `#1a3426` |
