# FutFamília: pedidos de uniformes

- **Site** (`index.html`): formulário de pedidos e mapa de patrocínio, publicado no GitHub Pages.
- **Painel** (`admin.html`): lista os pedidos e baixa o Excel. Pede senha.
- **Backend**: uma Planilha Google com Apps Script (`apps-script/`).

## 1. Planilha e Apps Script

1. Crie uma planilha nova no Google Sheets (ex.: "Pedidos FutFamília").
2. Abra **Extensões › Apps Script**.
3. No arquivo `Código.gs`, apague o conteúdo e cole o de `apps-script/Code.gs`.
4. Clique em **+ › Script**, dê o nome `Catalogo` e cole o conteúdo de `apps-script/Catalogo.gs`.
5. Salve. No seletor de funções, escolha **inicializarPlanilha** e clique em **Executar**.
   Autorize o acesso quando o Google pedir.
6. Abra **Execuções** (ou o registro que aparece embaixo) e copie a **senha do painel**.
   Para trocar a senha: no editor, rode `trocarSenha('nova-senha')` (ou edite a
   propriedade `SENHA_PAINEL` em Configurações do projeto › Propriedades do script).
7. **Implantar › Nova implantação › App da Web**
   - Executar como: **Eu**
   - Quem pode acessar: **Qualquer pessoa**
8. Copie a URL que termina em `/exec`.

## 2. Ligar o site

Cole a URL em `config.js`:

```js
var API_URL = 'https://script.google.com/macros/s/XXXX/exec';
```

## 3. Imagens

As fotos dos kits ficam em `img/` (JPG otimizado; originais em `img/originais/`, fora do git):

- `kit-novo.jpg`: kit completo novo
- `kit-antigo.jpg`: uniforme antigo
- `agasalho.jpg`: agasalho

Para trocar uma foto, substitua o arquivo mantendo o mesmo nome.
A `img/uniforme-patrocinios.png` já está no lugar.

## 4. GitHub Pages

Faça commit e push. No GitHub: **Settings › Pages › Deploy from a branch › main / (root)**.
Endereços:

- Site: `https://leonardosilva-ti.github.io/futfamilia/`
- Painel: `https://leonardosilva-ti.github.io/futfamilia/admin.html`

## Pagamentos e chave PIX

No painel, abra um pedido para registrar cada pagamento recebido (valor e observação).
O painel mostra quanto foi pago, quanto falta e a situação (Pendente, Parcial,
1ª parcela paga, Quitado). Os lançamentos ficam na aba **Pagamentos** da planilha.
A chave PIX exibida após o pedido é configurada no próprio painel.

## Meu pedido (área do cliente)

`meu-pedido.html`: o cliente entra com o telefone (vê e altera) ou só com o número do
pedido (só vê, telefone mascarado; para alterar confirma o telefone). Mostra pago/falta/PIX
e pode alterar dados e itens (não patrocínio nem pagamentos). No painel, em
Configurações, dá para bloquear as alterações pelos clientes.

## Mínimo de produção (agasalho e uniforme antigo)

O agasalho só é produzido com no mínimo `AGASALHO_MINIMO` unidades no total (em `config.js`,
hoje 6), e o uniforme antigo (só camiseta) com no mínimo `ANTIGO_MINIMO` camisetas (hoje 10),
somando todos os pedidos. A loja, o Meu pedido e o painel mostram quanto falta.

## Mudar preços, tamanhos ou patrocínios

1. Edite `catalogo.js`.
2. Copie o conteúdo para `apps-script/Catalogo.gs`. O teste confere que os dois são iguais.
3. No Apps Script, cole o novo `Catalogo` e faça **Implantar › Gerenciar implantações ›
   editar › Nova versão**. Se você criar uma implantação nova, a URL muda.

## Liberar um patrocínio

Na aba **Patrocínios**, apague as células de "ID Pedido" até "Data" da linha do espaço.
Ele volta a aparecer como livre no site.

## Testes

```bash
node --test tests/
```
