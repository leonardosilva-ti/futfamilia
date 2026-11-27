# Pedidos de Uniformes FutFamília Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Site estático de pedidos de uniformes e patrocínios, gravando numa Planilha Google via Apps Script, com painel e exportação Excel.

**Architecture:** `catalogo.js` é a única fonte de preços/tamanhos/espaços e do cálculo (UMD: navegador, Node e Apps Script, copiado como `apps-script/Catalogo.gs`). `apps-script/Code.gs` é a API (doGet/doPost) sobre a planilha. `tabelas.js` transforma itens em tabelas do Excel (puro, testável). Páginas `index.html`/`admin.html` consomem tudo.

**Tech Stack:** HTML/CSS/JS sem build; Google Apps Script V8; SheetJS 0.18.5 (cdnjs); testes `node --test` (Node 20).

**Spec:** `docs/superpowers/specs/2026-11-27-pedidos-uniformes-design.md`

## Global Constraints

- Preços: novo kit 94 / camiseta 47; antigo kit 94 / camiseta 47; agasalho kit 250 / blusa 145 / calça 105; G2/G3 camiseta masculina +12 por unidade.
- Patrocínios (11 espaços): p1 200, p2 160, p3 150, p4 140, p5 120, p6e/p6d 110, p7e/p7d 90, p8e/p8d 80; total 1330.
- Parcelas: 15/12 = metade arredondada para cima em centavos; 15/01 = total − primeira.
- Agasalho só para modelo Masculino.
- Servidor recalcula valores; nunca grava valor vindo do cliente.
- POST com `Content-Type: text/plain` (sem preflight).
- Textos da interface em português do Brasil.

## Review Focus

- Dois pedidos simultâneos pelo mesmo espaço → só o primeiro grava; o segundo recebe `patrocinio_indisponivel` e nada dele é gravado (teste em Task 2).
- Pessoa sem nenhum produto escolhido e pedido sem pessoas nem patrocínio → rejeitado com mensagem clara (Task 1 `validarPedido`).
- Tamanho que não pertence ao modelo (ex.: "G2" em Feminino, agasalho em Infantil) → rejeitado (Task 1).
- Quantidade 3 em kit → três linhas no Excel com valor unitário cada (Task 3).
- Falha de rede/API não configurada no envio → mensagem visível, dados do formulário preservados (Task 4, verificação manual).

---

### Task 1: Catálogo e cálculo

**Files:**
- Create: `catalogo.js`, `apps-script/Catalogo.gs` (cópia idêntica), `package.json` (`{"scripts":{"test":"node --test tests/"}}`)
- Test: `tests/catalogo.test.js`

**Interfaces:**
- Produces (global `Catalogo` / `module.exports`):
  - `PRODUTOS` — `{novo:{nome:'Uniforme novo',opcoes:{kit:94,camiseta:47}}, antigo:{nome:'Uniforme antigo',opcoes:{kit:94,camiseta:47}}, agasalho:{nome:'Agasalho',opcoes:{kit:250,blusa:145,calca:105}}}`
  - `TAMANHOS` — `{camiseta:{Masculino:[...],Feminino:[...],Infantil:[...]}, calcao:{Masculino,Feminino,Infantil}, jaqueta:[P..EXG], calca:[P..EXG]}` com as medidas da spec (`{t,medidas:{...}}`), e `MEDIDAS_OBS`.
  - `PATROCINIOS` — `[{id,local,valor,x,y,w,h}]` (x,y,w,h em % sobre a imagem 1040×953).
  - `calcularItem(pessoa) -> [{produto,opcao,tamanho,tamCalcao,qtd,unit,total}]`
  - `calcularPedido(pedido) -> {linhas:[{pessoa,...linha}], patrocinios:[{id,local,valor}], total, parcela1, parcela2}`
  - `validarPedido(pedido) -> string[]` (vazio = ok)
  - Formato `pedido`: `{responsavel, telefone, observacoes, pessoas:[{nome,numero,modelo,qtd,novo:{opcao,tamanho,tamCalcao}|null, antigo:{...}|null, agasalho:{opcao,tamJaqueta,tamCalca}|null}], patrocinios:[{id}], marca}`

- [ ] **Step 1: testes** — `tests/catalogo.test.js` com `node:test`:
  - masc kit novo M, qtd 1 → total 94; masc camiseta novo G2 qtd 2 → 2×(47+12)=118; masc kit antigo G3 → 106.
  - agasalho kit → 250, blusa → 145, calça → 105.
  - pedido com patrocínios p1+p8e → +280; `PATROCINIOS` soma 1330 e tem 11 ids.
  - total 245.5 → parcela1 122.75, parcela2 122.75; total 47 → 23.5/23.5; parcelas sempre somam o total.
  - `validarPedido`: sem responsável/telefone → erro; telefone com < 10 dígitos → erro; pessoa sem produto → erro; agasalho em Feminino → erro; "G2" em Feminino → erro; kit sem tamCalcao → erro; patrocínio id inexistente ou repetido → erro; sem pessoas e sem patrocínio → erro; patrocínio sem marca → erro; pedido válido → `[]`.
  - `apps-script/Catalogo.gs` tem conteúdo idêntico a `catalogo.js`.
- [ ] **Step 2:** `npm test` → FAIL (módulo inexistente).
- [ ] **Step 3:** implementar `catalogo.js` (UMD: `if (typeof module!=='undefined') module.exports=Catalogo;` com `var Catalogo` global) e copiar para `Catalogo.gs`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** commit `feat: catálogo de preços, tamanhos e patrocínios`.

### Task 2: Apps Script (Code.gs)

**Files:**
- Create: `apps-script/Code.gs`
- Test: `tests/code.test.js` (carrega `Catalogo.gs` + `Code.gs` num `vm` com stubs em memória de `SpreadsheetApp`, `LockService`, `PropertiesService`, `ContentService`, `Utilities`, `Logger`)

**Interfaces:**
- Consumes: `Catalogo.validarPedido`, `Catalogo.calcularPedido`, `Catalogo.PATROCINIOS`.
- Produces:
  - `inicializarPlanilha()` — cria/ajusta abas `Pedidos`, `Itens`, `Patrocínios` (cabeçalhos da spec, congelados, negrito); preenche as 11 linhas de patrocínio se faltarem; gera `SENHA_PAINEL` (8 caracteres) se ausente e registra no Logger. Idempotente.
  - `trocarSenha(nova)`.
  - `doGet(e)`: `acao=patrocinios` → `{ok:true, reservados:[ids]}`.
  - `doPost(e)`: corpo JSON. `acao:'pedido'` → `{ok:true,id,total,parcela1,parcela2}` | `{ok:false,erro:'validacao',mensagens}` | `{ok:false,erro:'patrocinio_indisponivel',ids}`. `acao:'admin'` → senha errada `{ok:false,erro:'senha'}`; certa `{ok:true,pedidos,itens,patrocinios}` (objetos com chaves dos cabeçalhos).
  - ID do pedido: `FF-` + 4 dígitos sequenciais (`FF-0001`).
  - Toda resposta JSON via `ContentService...setMimeType(JSON)`.

- [ ] **Step 1: testes**: inicializar duas vezes → 3 abas, 11 patrocínios, senha gerada uma vez; pedido válido grava 1 linha em Pedidos e N em Itens com valores recalculados (cliente manda `total:1` e é ignorado); pedido com p1 reserva p1; segundo pedido com p1 → `patrocinio_indisponivel`, Pedidos continua com 1 linha; `doGet` lista p1; admin com senha errada/certa.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** implementar; `LockService.getScriptLock().waitLock(20000)` em volta de checar+gravar.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** commit `feat: API Apps Script com reserva de patrocínio`.

### Task 3: Tabelas do Excel

**Files:**
- Create: `tabelas.js` (UMD, global `Tabelas`)
- Test: `tests/tabelas.test.js`

**Interfaces:**
- Consumes: linhas de `itens` do admin (chaves = cabeçalhos da aba Itens) e `patrocinios`/`pedidos`.
- Produces: `montarTabelas({pedidos,itens,patrocinios}) -> [{aba, colunas:[...], linhas:[[...]]}]`
  - Abas uniforme novo, sempre presentes, nesta ordem: `Novo - Kit Masc`, `Novo - Camiseta Masc`, `Novo - Kit Fem`, `Novo - Camiseta Fem`, `Novo - Kit Infantil`, `Novo - Camiseta Infantil`; colunas `NOME, NÚMERO, TAMANHO, MODELO, TAM. CALÇÃO, VALOR` (MODELO em maiúsculas; calção `-` em camiseta; número vazio → `-`).
  - Mesmo padrão `Antigo - ...`, só se houver linhas.
  - `Agasalho` (se houver): `NOME, TAM. JAQUETA, TAM. CALÇA, OPÇÃO, VALOR`.
  - `Patrocínios`: `LOCAL, VALOR, MARCA, RESPONSÁVEL, TELEFONE, PEDIDO` (só reservados).
  - `Pedidos`: `PEDIDO, DATA, RESPONSÁVEL, TELEFONE, TOTAL, 15/12, 15/01`.
  - Qtd N → N linhas com valor unitário.
- [ ] **Step 1: testes** para as regras acima (inclui qtd 3 → 3 linhas; abas antigas ausentes quando vazias; 6 abas novas presentes mesmo vazias).
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS.
- [ ] **Step 5:** commit `feat: montagem das tabelas de exportação`.

### Task 4: Formulário público

**Files:**
- Create: `index.html`, `style.css`, `app.js`, `config.js` (`var API_URL = '';`), `img/` (com `uniforme-patrocinios.png` movida da raiz)

**Interfaces:**
- Consumes: `Catalogo.*`, `API_URL`.
- Comportamento: cabeçalho; dados do responsável (telefone com máscara); botão "Adicionar pessoa" gera cartão (modelo, nome, número opcional, qtd, 3 blocos de produto com radios "Não quero/Kit/Só camiseta…", selects de tamanho filtrados pelo modelo, bloco agasalho escondido se modelo ≠ Masculino, `<details>` com tabela de medidas, imagem do kit com `onerror` que esconde); seção patrocínio com a imagem e botões absolutos por `PATROCINIOS` (livre/selecionado/reservado), campo marca obrigatório se algum selecionado; resumo fixo com total e parcelas recalculado a cada `input`; envio: `validarPedido` local → POST → sucesso mostra tela de confirmação com ID e valores; `patrocinio_indisponivel` marca os espaços como reservados e avisa; erro de rede mostra aviso e mantém o formulário. Se `API_URL` vazio: aviso "API não configurada" e patrocínios aparecem todos livres.
- [ ] **Step 1:** `node --check app.js` e abrir via `python3 -m http.server` respondendo 200 para `/`, `/app.js`, `/catalogo.js`.
- [ ] **Step 2:** commit `feat: formulário de pedidos e mapa de patrocínio`.

### Task 5: Painel

**Files:**
- Create: `admin.html`, `admin.js`

**Interfaces:**
- Consumes: `API_URL`, `Tabelas.montarTabelas`, SheetJS `XLSX` (`https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js`).
- Comportamento: campo senha (guardado em `sessionStorage` com try/catch) → POST `admin`; cards de resumo (nº pedidos, total geral, total 15/12, total 15/01, patrocínios vendidos x/11); lista de pedidos expansível com itens; botão "Baixar Excel" → `XLSX.utils.aoa_to_sheet` por tabela, arquivo `pedidos-futfamilia-AAAA-MM-DD.xlsx`.
- [ ] **Step 1:** `node --check admin.js`; servidor local responde 200 em `/admin.html`.
- [ ] **Step 2:** commit `feat: painel com exportação Excel`.

### Task 6: Implantação

**Files:**
- Create: `LEIA-ME.md`, `.gitignore` (`node_modules/`)

- [ ] **Step 1:** LEIA-ME: criar planilha → Extensões › Apps Script → colar `Code.gs` e `Catalogo.gs` → executar `inicializarPlanilha` (autorizar, ver senha no log) → Implantar › App da Web (executar como eu, qualquer pessoa) → URL em `config.js` → GitHub Pages (Settings › Pages › branch main / root) → imagens em `img/`. Ao mudar preço: editar `catalogo.js`, copiar para `Catalogo.gs`, nova versão da implantação.
- [ ] **Step 2:** `npm test` tudo verde; commit `docs: passo a passo de implantação`.
