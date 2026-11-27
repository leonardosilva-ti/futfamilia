const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar, resposta } = require('./gas-stub.js');

function post(ctx, corpo) {
  return resposta(ctx.doPost({ postData: { contents: JSON.stringify(corpo) } }));
}
function pedido(extra) {
  return Object.assign({
    acao: 'pedido', responsavel: 'Maria', telefone: '(11) 98888-7777', total: 1,
    pessoas: [
      { nome: 'JOAO', numero: '10', modelo: 'Masculino', qtd: 1, novo: { opcao: 'kit', tamanho: 'G2', tamCalcao: 'G' },
        agasalho: { opcao: 'blusa', tamJaqueta: 'M' } },
      { nome: 'ANA', numero: '', modelo: 'Feminino', qtd: 2, antigo: { opcao: 'camiseta', tamanho: 'M FEM' } },
    ],
    patrocinios: [], marca: '',
  }, extra);
}

test('inicializarPlanilha cria abas, patrocínios e senha uma única vez', () => {
  const { ctx, ss, props } = carregar();
  ctx.inicializarPlanilha();
  const senha = props.SENHA_PAINEL;
  ctx.inicializarPlanilha();
  assert.deepEqual(Object.keys(ss._abas).sort(), ['Itens', 'Patrocínios', 'Pedidos']);
  assert.equal(ss._abas['Patrocínios'].getLastRow(), 12);
  assert.equal(ss._abas['Pedidos'].getLastRow(), 1);
  assert.equal(senha.length, 8);
  assert.equal(props.SENHA_PAINEL, senha);
});

test('pedido válido grava pedido e itens com valores recalculados', () => {
  const { ctx, ss } = carregar();
  ctx.inicializarPlanilha();
  const r = post(ctx, pedido());
  // kit G2 106 + blusa 145 + 2 camisetas antigas 94 = 345
  assert.equal(r.ok, true);
  assert.equal(r.id, 'FF-0001');
  assert.equal(r.total, 345);
  assert.equal(r.parcela1, 172.5);
  const pedidos = ss._abas['Pedidos']._dados;
  assert.equal(pedidos.length, 2);
  assert.equal(pedidos[1][4], 345);
  assert.equal(ss._abas['Itens']._dados.length, 4);
  assert.equal(post(ctx, pedido()).id, 'FF-0002');
});

test('pedido inválido não grava e devolve mensagens', () => {
  const { ctx, ss } = carregar();
  ctx.inicializarPlanilha();
  const r = post(ctx, pedido({ telefone: '1' }));
  assert.equal(r.ok, false);
  assert.equal(r.erro, 'validacao');
  assert.ok(r.mensagens.length > 0);
  assert.equal(ss._abas['Pedidos'].getLastRow(), 1);
});

test('patrocínio reservado não pode ser reservado de novo', () => {
  const { ctx, ss } = carregar();
  ctx.inicializarPlanilha();
  const a = post(ctx, pedido({ patrocinios: [{ id: 'p1' }], marca: 'Padaria' }));
  assert.equal(a.ok, true);
  assert.equal(a.total, 545);
  const b = post(ctx, pedido({ patrocinios: [{ id: 'p1' }, { id: 'p2' }], marca: 'Mercado' }));
  assert.deepEqual([b.ok, b.erro, b.ids], [false, 'patrocinio_indisponivel', ['p1']]);
  assert.equal(ss._abas['Pedidos'].getLastRow(), 2);
  const reservados = resposta(ctx.doGet({ parameter: { acao: 'patrocinios' } })).reservados;
  assert.deepEqual(reservados, ['p1']);
  const linhaP1 = ss._abas['Patrocínios']._dados[1];
  assert.equal(linhaP1[3], 'FF-0001');
  assert.equal(linhaP1[6], 'Padaria');
});

test('admin exige a senha correta', () => {
  const { ctx, props } = carregar();
  ctx.inicializarPlanilha();
  post(ctx, pedido());
  assert.equal(post(ctx, { acao: 'admin', senha: 'errada' }).erro, 'senha');
  const r = post(ctx, { acao: 'admin', senha: props.SENHA_PAINEL });
  assert.equal(r.ok, true);
  assert.equal(r.pedidos.length, 1);
  assert.equal(r.pedidos[0]['Responsável'], 'Maria');
  assert.equal(r.itens.length, 3);
  assert.equal(r.itens[0]['Nome na camiseta'], 'JOAO');
  assert.equal(r.patrocinios.length, 11);
});

test('corpo inválido responde erro sem quebrar', () => {
  const { ctx } = carregar();
  ctx.inicializarPlanilha();
  const r = resposta(ctx.doPost({ postData: { contents: 'não é json' } }));
  assert.equal(r.ok, false);
});

test('ID do pedido não se repete depois de apagar uma linha', () => {
  const { ctx, ss } = carregar();
  ctx.inicializarPlanilha();
  post(ctx, pedido());
  post(ctx, pedido());
  ss._abas['Pedidos'].deleteRow(2); // apaga FF-0001
  assert.equal(post(ctx, pedido()).id, 'FF-0003');
});

test('chave PIX: painel lê e salva, pedido devolve a chave', () => {
  const { ctx, props } = carregar();
  ctx.inicializarPlanilha();
  const senha = props.SENHA_PAINEL;
  assert.equal(post(ctx, { acao: 'admin', senha }).config.pix, '');
  assert.equal(post(ctx, { acao: 'salvarPix', senha: 'errada', pix: 'x' }).erro, 'senha');
  assert.equal(post(ctx, { acao: 'salvarPix', senha, pix: '  fut@familia.com  ' }).ok, true);
  assert.equal(post(ctx, { acao: 'admin', senha }).config.pix, 'fut@familia.com');
  assert.equal(post(ctx, pedido()).pix, 'fut@familia.com');
});
