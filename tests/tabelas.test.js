const test = require('node:test');
const assert = require('node:assert/strict');
const { montarTabelas } = require('../tabelas.js');

function item(extra) {
  return Object.assign({
    'ID Pedido': 'FF-0001', 'Responsável': 'Maria', 'Telefone': '11988887777',
    'Nome na camiseta': 'JOAO', 'Número': '10', 'Modelo': 'Masculino',
    'Produto': 'Uniforme novo', 'Opção': 'Kit completo', 'Tamanho': 'M', 'Tam. calção': 'G',
    'Qtd': 1, 'Valor unitário': 94, 'Valor total': 94,
  }, extra);
}
const vazio = { pedidos: [], itens: [], patrocinios: [] };
const aba = (tabs, nome) => tabs.find((t) => t.aba === nome);

test('as 6 abas do uniforme novo existem sempre, na ordem', () => {
  const nomes = montarTabelas(vazio).map((t) => t.aba);
  assert.deepEqual(nomes.slice(0, 6), ['Novo - Kit Masc', 'Novo - Camiseta Masc', 'Novo - Kit Fem',
    'Novo - Camiseta Fem', 'Novo - Kit Infantil', 'Novo - Camiseta Infantil']);
  assert.deepEqual(aba(montarTabelas(vazio), 'Novo - Kit Masc').colunas,
    ['NOME', 'NÚMERO', 'TAMANHO', 'MODELO', 'TAM. CALÇÃO', 'VALOR']);
});

test('abas do uniforme antigo e agasalho só aparecem com dados', () => {
  const nomes = montarTabelas(vazio).map((t) => t.aba);
  assert.ok(!nomes.some((n) => n.startsWith('Antigo') || n === 'Agasalho'));
  const tabs = montarTabelas({ ...vazio, itens: [item({ Produto: 'Uniforme antigo', 'Opção': 'Só camiseta', 'Modelo': 'Feminino', 'Tam. calção': '-' })] });
  assert.deepEqual(aba(tabs, 'Antigo - Camiseta Fem').linhas, [['JOAO', '10', 'M', 'FEMININO', '-', 94]]);
});

test('quantidade vira uma linha por peça com valor unitário', () => {
  const tabs = montarTabelas({ ...vazio, itens: [item({ Qtd: 3, 'Valor unitário': 106, 'Valor total': 318, Tamanho: 'G2' })] });
  assert.deepEqual(aba(tabs, 'Novo - Kit Masc').linhas, Array(3).fill(['JOAO', '10', 'G2', 'MASCULINO', 'G', 106]));
});

test('camiseta usa hífen no calção e número vazio vira hífen', () => {
  const tabs = montarTabelas({ ...vazio, itens: [item({ 'Opção': 'Só camiseta', 'Tam. calção': '', 'Número': '', Modelo: 'Infantil', Tamanho: '8 anos', 'Valor unitário': 47 })] });
  assert.deepEqual(aba(tabs, 'Novo - Camiseta Infantil').linhas, [['JOAO', '-', '8 anos', 'INFANTIL', '-', 47]]);
});

test('agasalho tem colunas próprias', () => {
  const tabs = montarTabelas({ ...vazio, itens: [item({ Produto: 'Agasalho', 'Opção': 'Só blusa', Tamanho: 'GG', 'Tam. calção': '-', 'Valor unitário': 145 })] });
  const t = aba(tabs, 'Agasalho');
  assert.deepEqual(t.colunas, ['NOME', 'TAM. JAQUETA', 'TAM. CALÇA', 'OPÇÃO', 'VALOR']);
  assert.deepEqual(t.linhas, [['JOAO', 'GG', '-', 'Só blusa', 145]]);
});

test('patrocínios lista só os reservados e pedidos resume valores', () => {
  const tabs = montarTabelas({
    pedidos: [{ ID: 'FF-0001', Data: '2026-11-27T10:00:00.000Z', 'Responsável': 'Maria', Telefone: '119', Total: 94, 'Parcela 15/12': 47, 'Parcela 15/01': 47 }],
    itens: [],
    patrocinios: [
      { ID: 'p1', Local: 'Peito (master)', Valor: 200, 'ID Pedido': 'FF-0001', 'Responsável': 'Maria', Telefone: '119', Marca: 'Padaria' },
      { ID: 'p2', Local: 'Costas superior', Valor: 160, 'ID Pedido': '' },
    ],
  });
  assert.deepEqual(aba(tabs, 'Patrocínios').linhas, [['Peito (master)', 200, 'Padaria', 'Maria', '119', 'FF-0001']]);
  assert.deepEqual(aba(tabs, 'Pedidos').colunas, ['PEDIDO', 'DATA', 'RESPONSÁVEL', 'TELEFONE', 'TOTAL', '15/12', '15/01', 'PAGO', 'FALTA', 'SITUAÇÃO']);
  assert.deepEqual(aba(tabs, 'Pedidos').linhas[0].slice(2), ['Maria', '119', 94, 47, 47, 0, 94, 'Pendente']);
});

test('situacaoPagamento classifica pelo valor pago', () => {
  const { situacaoPagamento } = require('../tabelas.js');
  const ped = { Total: 100, 'Parcela 15/12': 50 };
  assert.equal(situacaoPagamento(ped, 0), 'Pendente');
  assert.equal(situacaoPagamento(ped, 20), 'Parcial');
  assert.equal(situacaoPagamento(ped, 50), '1ª parcela paga');
  assert.equal(situacaoPagamento(ped, 100), 'Quitado');
  assert.equal(situacaoPagamento(ped, 120), 'Quitado');
});

test('pedidos somam pagamentos e aba Pagamentos lista cada lançamento', () => {
  const tabs = montarTabelas({
    pedidos: [{ ID: 'FF-0001', Data: '', 'Responsável': 'Maria', Telefone: '119', Total: 100, 'Parcela 15/12': 50, 'Parcela 15/01': 50 }],
    itens: [], patrocinios: [],
    pagamentos: [
      { ID: 'PG-0001', 'ID Pedido': 'FF-0001', Data: '', Valor: 30, 'Observação': 'pix' },
      { ID: 'PG-0002', 'ID Pedido': 'FF-0001', Data: '', Valor: 25.5, 'Observação': '' },
    ],
  });
  assert.deepEqual(aba(tabs, 'Pedidos').linhas[0].slice(7), [55.5, 44.5, '1ª parcela paga']);
  const pg = aba(tabs, 'Pagamentos');
  assert.deepEqual(pg.colunas, ['PEDIDO', 'RESPONSÁVEL', 'DATA', 'VALOR', 'OBSERVAÇÃO']);
  assert.deepEqual(pg.linhas.map((l) => [l[0], l[1], l[3], l[4]]), [['FF-0001', 'Maria', 30, 'pix'], ['FF-0001', 'Maria', 25.5, '']]);
});

test('itemParaPessoa converte linha da planilha de volta para o formato do formulário', () => {
  const { itemParaPessoa } = require('../tabelas.js');
  assert.deepEqual(itemParaPessoa(item({ Qtd: 2 })),
    { nome: 'JOAO', numero: '10', modelo: 'Masculino', qtd: 2, novo: { opcao: 'kit', tamanho: 'M', tamCalcao: 'G' }, antigo: null, agasalho: null });
  assert.deepEqual(itemParaPessoa(item({ Produto: 'Uniforme antigo', 'Opção': 'Só camiseta', 'Tam. calção': '-', 'Número': '' })).antigo,
    { opcao: 'camiseta', tamanho: 'M', tamCalcao: '' });
  assert.deepEqual(itemParaPessoa(item({ Produto: 'Agasalho', 'Opção': 'Só calça', Tamanho: '-', 'Tam. calção': 'GG' })).agasalho,
    { opcao: 'calca', tamJaqueta: '', tamCalca: 'GG' });
});
