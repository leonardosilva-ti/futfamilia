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
  assert.deepEqual(Object.keys(ss._abas).sort(), ['Itens', 'Pagamentos', 'Patrocínios', 'Pedidos']);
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

test('pagamentos: registrar, listar no painel e remover', () => {
  const { ctx, props, ss } = carregar();
  ctx.inicializarPlanilha();
  const senha = props.SENHA_PAINEL;
  post(ctx, pedido()); // FF-0001, total 345
  assert.equal(post(ctx, { acao: 'registrarPagamento', senha: 'x', pedido: 'FF-0001', valor: 10 }).erro, 'senha');
  assert.equal(post(ctx, { acao: 'registrarPagamento', senha, pedido: 'FF-9999', valor: 10 }).erro, 'pedido_inexistente');
  assert.equal(post(ctx, { acao: 'registrarPagamento', senha, pedido: 'FF-0001', valor: 0 }).erro, 'valor_invalido');
  assert.equal(post(ctx, { acao: 'registrarPagamento', senha, pedido: 'FF-0001', valor: 'abc' }).erro, 'valor_invalido');
  const a = post(ctx, { acao: 'registrarPagamento', senha, pedido: 'FF-0001', valor: 50.555, obs: 'pix' });
  assert.equal(a.ok, true);
  assert.equal(a.pagamento.ID, 'PG-0001');
  assert.equal(a.pagamento.Valor, 50.56);
  post(ctx, { acao: 'registrarPagamento', senha, pedido: 'FF-0001', valor: 20 });
  let painel = post(ctx, { acao: 'admin', senha });
  assert.deepEqual(painel.pagamentos.map((p) => [p.ID, p['ID Pedido'], p.Valor, p['Observação']]),
    [['PG-0001', 'FF-0001', 50.56, 'pix'], ['PG-0002', 'FF-0001', 20, '']]);
  assert.equal(post(ctx, { acao: 'removerPagamento', senha, id: 'PG-0001' }).ok, true);
  assert.equal(post(ctx, { acao: 'removerPagamento', senha, id: 'PG-0001' }).erro, 'pagamento_inexistente');
  painel = post(ctx, { acao: 'admin', senha });
  assert.deepEqual(painel.pagamentos.map((p) => p.ID), ['PG-0002']);
  assert.equal(post(ctx, { acao: 'registrarPagamento', senha, pedido: 'FF-0001', valor: 5 }).pagamento.ID, 'PG-0003');
  assert.ok(ss._abas['Pagamentos']);
});

test('pagamentos funcionam mesmo sem rodar inicializarPlanilha de novo', () => {
  const { ctx, props, ss } = carregar();
  ctx.inicializarPlanilha();
  delete ss._abas['Pagamentos']; // planilha criada antes desta versão
  post(ctx, pedido());
  assert.equal(post(ctx, { acao: 'admin', senha: props.SENHA_PAINEL }).pagamentos.length, 0);
  assert.equal(post(ctx, { acao: 'registrarPagamento', senha: props.SENHA_PAINEL, pedido: 'FF-0001', valor: 10 }).ok, true);
});

function editar(ctx, senha, id, extra) {
  return post(ctx, { acao: 'editarPedido', senha, id, pedido: pedido(extra) });
}

test('editarPedido valida senha, pedido e dados', () => {
  const { ctx, props } = carregar();
  ctx.inicializarPlanilha();
  const senha = props.SENHA_PAINEL;
  post(ctx, pedido());
  assert.equal(editar(ctx, 'x', 'FF-0001').erro, 'senha');
  assert.equal(editar(ctx, senha, 'FF-0099').erro, 'pedido_inexistente');
  assert.equal(editar(ctx, senha, 'FF-0001', { telefone: '1' }).erro, 'validacao');
});

test('editarPedido troca dados e itens, recalcula e preserva ID, data e outros pedidos', () => {
  const { ctx, props, ss } = carregar();
  ctx.inicializarPlanilha();
  const senha = props.SENHA_PAINEL;
  post(ctx, pedido()); // FF-0001: 3 linhas de itens
  post(ctx, pedido({ responsavel: 'Outro' })); // FF-0002
  const dataOriginal = ss._abas['Pedidos']._dados[1][1];
  const r = editar(ctx, senha, 'FF-0001', {
    responsavel: 'Maria Silva', observacoes: 'trocou tamanho',
    pessoas: [{ nome: 'ana', numero: '7', modelo: 'Feminino', qtd: 1, novo: { opcao: 'kit', tamanho: 'G FEM', tamCalcao: 'G' } }],
  });
  assert.deepEqual([r.ok, r.total, r.parcela1, r.parcela2], [true, 94, 47, 47]);
  const linha = ss._abas['Pedidos']._dados[1];
  assert.deepEqual([linha[0], linha[1], linha[2], linha[4], linha[7]], ['FF-0001', dataOriginal, 'Maria Silva', 94, 'trocou tamanho']);
  const itens = ss._abas['Itens']._dados.slice(1);
  assert.deepEqual(itens.filter((l) => l[0] === 'FF-0001').map((l) => [l[4], l[6], l[9], l[10]]), [['ANA', 'Feminino', 'G FEM', 'G']]);
  assert.equal(itens.filter((l) => l[0] === 'FF-0002').length, 3);
});

test('editarPedido libera e reserva patrocínios sem tomar espaço de outro pedido', () => {
  const { ctx, props, ss } = carregar();
  ctx.inicializarPlanilha();
  const senha = props.SENHA_PAINEL;
  post(ctx, pedido({ patrocinios: [{ id: 'p1' }], marca: 'Padaria' })); // FF-0001
  post(ctx, pedido({ patrocinios: [{ id: 'p3' }], marca: 'Mercado' })); // FF-0002
  const bloqueado = editar(ctx, senha, 'FF-0001', { patrocinios: [{ id: 'p3' }], marca: 'Padaria' });
  assert.deepEqual([bloqueado.erro, bloqueado.ids], ['patrocinio_indisponivel', ['p3']]);
  const r = editar(ctx, senha, 'FF-0001', { patrocinios: [{ id: 'p1' }, { id: 'p2' }], marca: 'Padaria Nova' });
  assert.equal(r.ok, true);
  let reservados = resposta(ctx.doGet({ parameter: { acao: 'patrocinios' } })).reservados.sort();
  assert.deepEqual(reservados, ['p1', 'p2', 'p3']);
  assert.equal(ss._abas['Patrocínios']._dados[2][6], 'Padaria Nova'); // p2
  editar(ctx, senha, 'FF-0001', { patrocinios: [] });
  reservados = resposta(ctx.doGet({ parameter: { acao: 'patrocinios' } })).reservados;
  assert.deepEqual(reservados, ['p3']);
});

test('consultarPedido exige número e telefone corretos e devolve o pedido com pago e PIX', () => {
  const { ctx, props } = carregar();
  ctx.inicializarPlanilha();
  const senha = props.SENHA_PAINEL;
  post(ctx, pedido({ patrocinios: [{ id: 'p1' }], marca: 'Padaria' })); // FF-0001, tel (11) 98888-7777, total 545
  post(ctx, { acao: 'salvarPix', senha, pix: 'chave@pix' });
  post(ctx, { acao: 'registrarPagamento', senha, pedido: 'FF-0001', valor: 45, obs: 'pix' });
  assert.equal(post(ctx, { acao: 'consultarPedido', id: 'FF-0001', telefone: '11900000000' }).erro, 'nao_encontrado');
  assert.equal(post(ctx, { acao: 'consultarPedido', id: 'FF-0009', telefone: '11988887777' }).erro, 'nao_encontrado');
  const r = post(ctx, { acao: 'consultarPedido', id: ' ff-0001 ', telefone: '11 98888 7777' });
  assert.equal(r.ok, true);
  assert.equal(r.pedido.ID, 'FF-0001');
  assert.equal(r.pedido.Total, 545);
  assert.equal(r.itens.length, 3);
  assert.deepEqual(r.patrocinios.map((p) => [p.ID, p.Marca]), [['p1', 'Padaria']]);
  assert.equal(r.pago, 45);
  assert.equal(r.pagamentos.length, 1);
  assert.equal(r.pix, 'chave@pix');
  assert.equal(r.edicaoLiberada, true);
  assert.equal(r.acesso, 'completo');
});

test('editarMeuPedido altera itens e dados, mantém patrocínio e pagamentos', () => {
  const { ctx, props, ss } = carregar();
  ctx.inicializarPlanilha();
  const senha = props.SENHA_PAINEL;
  post(ctx, pedido({ patrocinios: [{ id: 'p1' }], marca: 'Padaria' }));
  post(ctx, { acao: 'registrarPagamento', senha, pedido: 'FF-0001', valor: 45 });
  const novo = { responsavel: 'Maria S.', telefone: '(11) 98888-7777', observacoes: '',
    pessoas: [{ nome: 'ana', numero: '', modelo: 'Infantil', qtd: 1, novo: { opcao: 'camiseta', tamanho: '8 anos' } }],
    patrocinios: [], marca: '' }; // tentativa de tirar o patrocínio deve ser ignorada
  assert.equal(post(ctx, { acao: 'editarMeuPedido', id: 'FF-0001', telefone: '0000000000', pedido: novo }).erro, 'nao_encontrado');
  const r = post(ctx, { acao: 'editarMeuPedido', id: 'FF-0001', telefone: '11988887777', pedido: novo });
  assert.deepEqual([r.ok, r.total], [true, 247]); // 47 + patrocínio p1 200
  assert.equal(ss._abas['Pedidos']._dados[1][2], 'Maria S.');
  assert.deepEqual(resposta(ctx.doGet({ parameter: { acao: 'patrocinios' } })).reservados, ['p1']);
  assert.equal(ss._abas['Pagamentos']._dados.length, 2);
});

test('admin pode bloquear a edição pelos clientes', () => {
  const { ctx, props } = carregar();
  ctx.inicializarPlanilha();
  const senha = props.SENHA_PAINEL;
  post(ctx, pedido());
  assert.equal(post(ctx, { acao: 'admin', senha }).config.edicaoCliente, true);
  assert.equal(post(ctx, { acao: 'salvarConfig', senha: 'x', edicaoCliente: false }).erro, 'senha');
  assert.equal(post(ctx, { acao: 'salvarConfig', senha, edicaoCliente: false }).ok, true);
  assert.equal(post(ctx, { acao: 'admin', senha }).config.edicaoCliente, false);
  assert.equal(post(ctx, { acao: 'consultarPedido', id: 'FF-0001', telefone: '11988887777' }).edicaoLiberada, false);
  const r = post(ctx, { acao: 'editarMeuPedido', id: 'FF-0001', telefone: '11988887777', pedido: pedido() });
  assert.equal(r.erro, 'edicao_bloqueada');
});

test('PIX guarda instituição e nome do recebedor e devolve nas telas do cliente', () => {
  const { ctx, props } = carregar();
  ctx.inicializarPlanilha();
  const senha = props.SENHA_PAINEL;
  const r = post(ctx, { acao: 'salvarPix', senha, pix: 'chave@pix', banco: ' Nubank ', nome: ' Leonardo S. ' });
  assert.deepEqual([r.ok, r.pix, r.banco, r.nome], [true, 'chave@pix', 'Nubank', 'Leonardo S.']);
  const cfg = post(ctx, { acao: 'admin', senha }).config;
  assert.deepEqual([cfg.pix, cfg.pixBanco, cfg.pixNome], ['chave@pix', 'Nubank', 'Leonardo S.']);
  const ped = post(ctx, pedido());
  assert.deepEqual([ped.pix, ped.pixBanco, ped.pixNome], ['chave@pix', 'Nubank', 'Leonardo S.']);
  const meu = post(ctx, { acao: 'consultarPedido', id: 'FF-0001', telefone: '11988887777' });
  assert.deepEqual([meu.pix, meu.pixBanco, meu.pixNome], ['chave@pix', 'Nubank', 'Leonardo S.']);
});

test('consultarPedido só com telefone: um pedido abre direto, vários viram lista', () => {
  const { ctx } = carregar();
  ctx.inicializarPlanilha();
  post(ctx, pedido()); // FF-0001 tel 11988887777
  const um = post(ctx, { acao: 'consultarPedido', telefone: '(11) 98888-7777' });
  assert.deepEqual([um.ok, um.acesso, um.pedido.ID], [true, 'completo', 'FF-0001']);
  post(ctx, pedido({ responsavel: 'Maria de novo' })); // FF-0002 mesmo telefone
  post(ctx, pedido({ telefone: '(21) 97777-6666' })); // FF-0003 outro telefone
  const varios = post(ctx, { acao: 'consultarPedido', telefone: '11988887777' });
  assert.equal(varios.ok, true);
  assert.deepEqual(varios.lista.map((p) => p.ID), ['FF-0001', 'FF-0002']);
  assert.equal(varios.pedido, undefined);
  assert.equal(post(ctx, { acao: 'consultarPedido', telefone: '31911112222' }).erro, 'nao_encontrado');
});

test('consultarPedido só com número: leitura, telefone mascarado, sem edição', () => {
  const { ctx } = carregar();
  ctx.inicializarPlanilha();
  post(ctx, pedido());
  const r = post(ctx, { acao: 'consultarPedido', id: 'FF-0001' });
  assert.deepEqual([r.ok, r.acesso, r.edicaoLiberada], [true, 'leitura', false]);
  assert.ok(!r.pedido.Telefone.includes('98888'));
  assert.ok(r.pedido.Telefone.endsWith('7777'));
  assert.equal(r.itens.length, 3);
  assert.equal(post(ctx, { acao: 'consultarPedido' }).erro, 'nao_encontrado');
  assert.equal(post(ctx, { acao: 'editarMeuPedido', id: 'FF-0001', pedido: pedido() }).erro, 'nao_encontrado');
});

test('total de agasalhos aparece no status público, em Meu pedido e no painel', () => {
  const { ctx, props } = carregar();
  ctx.inicializarPlanilha();
  const status = () => resposta(ctx.doGet({ parameter: { acao: 'patrocinios' } }));
  assert.equal(status().agasalhos, 0);
  post(ctx, pedido()); // 1 agasalho (blusa, qtd 1)
  post(ctx, pedido({ pessoas: [{ nome: 'X', modelo: 'Masculino', qtd: 3, agasalho: { opcao: 'calca', tamCalca: 'G' } }] }));
  assert.equal(status().agasalhos, 4);
  assert.equal(post(ctx, { acao: 'consultarPedido', id: 'FF-0001', telefone: '11988887777' }).agasalhosTotal, 4);
  assert.equal(post(ctx, { acao: 'admin', senha: props.SENHA_PAINEL }).agasalhosTotal, 4);
});

test('total de camisetas do uniforme antigo aparece no status público, em Meu pedido e no painel', () => {
  const { ctx, props } = carregar();
  ctx.inicializarPlanilha();
  const status = () => resposta(ctx.doGet({ parameter: { acao: 'patrocinios' } }));
  assert.equal(status().antigos, 0);
  post(ctx, pedido()); // 2 camisetas antigas (ANA, qtd 2)
  post(ctx, pedido({ pessoas: [{ nome: 'X', modelo: 'Masculino', qtd: 3, antigo: { opcao: 'camiseta', tamanho: 'G' } }] }));
  assert.equal(status().antigos, 5);
  assert.equal(post(ctx, { acao: 'consultarPedido', id: 'FF-0001', telefone: '11988887777' }).antigosTotal, 5);
  assert.equal(post(ctx, { acao: 'admin', senha: props.SENHA_PAINEL }).antigosTotal, 5);
});
