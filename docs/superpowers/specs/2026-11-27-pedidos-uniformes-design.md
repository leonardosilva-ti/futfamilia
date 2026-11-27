# Pedidos de uniformes FutFamília: desenho

Aprovado em 2026-11-27.

## Intenção

O pessoal do FutFamília precisa de um site para fazer pedidos de uniformes e
reservar espaços de patrocínio. Os organizadores precisam de um painel para ver os
pedidos e baixar as listas que vão para o fornecedor.

## Objetivos

- Formulário público. Começa com o nome e o telefone de quem pede. Uma pessoa pode pedir
  para **várias pessoas**.
- Por pessoa: modelo (Masculino / Feminino / Infantil), nome na camiseta, número
  (opcional), quantidade e:
  - **Uniforme novo**: kit completo R$ 94 | só camiseta R$ 47 | nenhum
  - **Uniforme antigo** (camiseta + calção + meião): kit R$ 94 | só camiseta R$ 47 |
    nenhum. Mesmas medidas do novo.
  - **Agasalho** (só no Masculino): kit R$ 250 | só blusa R$ 145 | só calça R$ 105 | nenhum
  - Os tamanhos aparecem de acordo com o modelo e a peça escolhidos, com a tabela de medidas visível.
  - Camiseta masculina G2/G3: **+R$ 12 por unidade** (vale para o uniforme novo e o antigo).
- **Patrocínio**: 11 espaços sobre a imagem `uniforme-patrocinios.png`. O livre é clicável; o reservado fica
  cinza com "Reservado". Depois de salvo, ninguém mais consegue reservar o mesmo espaço.
- Resumo: total, **metade em 15/12** e **metade em 15/01**. O patrocínio entra no total.
- Painel com senha: lista os pedidos e baixa um Excel.

## Fora do escopo

Pagamento online, login Google, upload de logo (combinado por WhatsApp), editar ou cancelar
pedidos pelo site (isso é feito direto na planilha).

## Restrições

- Os dados ficam numa Planilha Google, por meio do Apps Script (`Code.gs`) publicado como App da Web.
- O site é estático (GitHub Pages do repositório `leonardosilva-ti/futfamilia`).
- O servidor **recalcula os preços** e não confia no valor enviado pelo navegador.

## Abordagens

1. **Site estático + Apps Script como API (escolhida):** o site fica no GitHub Pages e o `Code.gs`
   responde `doGet`/`doPost` com JSON. Usa a planilha que vocês escolheram e o
   endereço fica bonito.
2. Site servido pelo próprio Apps Script (HtmlService): dispensa o GitHub Pages, mas abre num endereço
   `script.google.com` feio, com o aviso "criado por um usuário do Google".
3. Google Forms: não comporta várias pessoas por pedido, preço dinâmico nem o mapa de
   patrocínio.

## Tabela de patrocínio (valores do texto; total corrigido)

| ID   | Local                    | Valor |
|------|--------------------------|-------|
| p1   | Peito (master)           | 200   |
| p2   | Costas superior          | 160   |
| p3   | Barriga                  | 150   |
| p4   | Costas inferior          | 140   |
| p5   | Barra frontal            | 120   |
| p6e  | Manga esquerda           | 110   |
| p6d  | Manga direita            | 110   |
| p7e  | Ombro esquerdo           | 90    |
| p7d  | Ombro direito            | 90    |
| p8e  | Calção esquerdo          | 80    |
| p8d  | Calção direito           | 80    |

O total com todos os espaços vendidos é **R$ 1.330**. O texto dizia R$ 1.360, mas a soma da tabela dá 1.330.

## Planilha (criada por `inicializarPlanilha()`)

- **Pedidos**: ID, Data, Responsável, Telefone, Total, Parcela 15/12, Parcela 15/01, Observações
- **Itens**: uma linha por produto por pessoa. ID Pedido, Data, Responsável, Telefone,
  Nome na camiseta, Número, Modelo, Produto (Uniforme novo / Uniforme antigo /
  Agasalho), Opção, Tamanho (camiseta ou jaqueta), Tam. calção (calção ou calça), Qtd,
  Valor unitário, Valor total
- **Patrocínios**: já vem com as 11 linhas. ID, Local, Valor, ID Pedido, Responsável,
  Telefone, Marca, Data. Um espaço está reservado quando a coluna "ID Pedido" está preenchida.
  Para liberar um espaço, basta apagar essa célula na planilha.

## API (`Code.gs`)

- `GET ?acao=patrocinios` (público): devolve os IDs dos espaços já reservados.
- `POST` com corpo JSON enviado como `text/plain` (evita o preflight CORS):
  - `{acao:"pedido", ...}`: valida, recalcula os valores, e com `LockService` confere de novo
    os patrocínios. Se algum espaço já tiver sido reservado, responde com erro
    `patrocinio_indisponivel` e a lista dos espaços; nada é gravado.
  - `{acao:"admin", senha}`: devolve pedidos, itens e patrocínios. A senha fica em
    Script Properties `SENHA_PAINEL`; `inicializarPlanilha()` gera uma se ela não existir e
    mostra no log.

## Excel do painel

Uma aba por tabela. Colunas: **NOME · NÚMERO · TAMANHO · MODELO · TAM. CALÇÃO · VALOR**
(TAM. CALÇÃO aparece como "-" quando é só camiseta). A quantidade vira uma linha por peça.

- Uniforme novo: kit masc, só camiseta masc, kit fem, só camiseta fem, kit infantil,
  só camiseta infantil. As 6 abas saem sempre, mesmo vazias.
- Uniforme antigo: as mesmas 6 divisões (só sai a aba que tem dado).
- Agasalho: NOME · TAM. JAQUETA · TAM. CALÇA · OPÇÃO · VALOR ("-" no que não foi pedido).
- Patrocínios vendidos, mais a aba Pedidos (responsável, telefone, total, parcelas).

## Decisões tomadas por mim (Claude)

- O calção do kit infantil usa os mesmos tamanhos por idade da camiseta infantil, porque não existe
  tabela de shorts infantil.
- O calção do kit feminino usa a tabela de Shorts Feminino (Dri Fit).
- No patrocínio, "esquerdo/direito" segue a posição na imagem, do ponto de vista de quem olha.
- As imagens dos kits ficam em `img/kit-novo.jpg`, `img/kit-antigo.jpg` e `img/agasalho.jpg`
  (o usuário coloca os arquivos). Enquanto o arquivo não existe, a imagem fica escondida.
- O endereço da API fica em `config.js` e é preenchido depois da implantação.
- O Excel é gerado no navegador com SheetJS (cdnjs).
- O telefone usa máscara `(00) 00000-0000` e é obrigatório.

## Arquivos

`index.html`, `admin.html`, `style.css`, `catalogo.js` (preços, tamanhos e espaços;
também usado nos testes), `app.js`, `admin.js`, `config.js`, `apps-script/Code.gs`,
`LEIA-ME.md` (passo a passo da implantação).
