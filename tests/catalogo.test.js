const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../catalogo.js');

function pessoa(extra) {
  return Object.assign({ nome: 'JOAO', numero: '10', modelo: 'Masculino', qtd: 1, novo: null, antigo: null, agasalho: null }, extra);
}
function pedido(extra) {
  return Object.assign({ responsavel: 'Maria', telefone: '(11) 98888-7777', pessoas: [], patrocinios: [], marca: '' }, extra);
}

test('kit novo masculino M custa 94', () => {
  const p = C.calcularPedido(pedido({ pessoas: [pessoa({ novo: { opcao: 'kit', tamanho: 'M', tamCalcao: 'M' } })] }));
  assert.equal(p.total, 94);
});

test('camiseta nova G2 qtd 2 soma adicional por unidade', () => {
  const p = C.calcularPedido(pedido({ pessoas: [pessoa({ qtd: 2, novo: { opcao: 'camiseta', tamanho: 'G2' } })] }));
  assert.equal(p.total, 118);
  assert.equal(p.linhas[0].unit, 59);
});

test('camiseta antiga G3 custa 59', () => {
  const p = C.calcularPedido(pedido({ pessoas: [pessoa({ antigo: { opcao: 'camiseta', tamanho: 'G3' } })] }));
  assert.equal(p.total, 59);
});

test('uniforme antigo não aceita kit (só camiseta)', () => {
  const erros = C.validarPedido(pedido({ pessoas: [pessoa({ antigo: { opcao: 'kit', tamanho: 'M', tamCalcao: 'G' } })] }));
  assert.ok(erros.some((e) => e.includes('opção inválida no uniforme antigo')));
});

test('agasalho kit, blusa e calça', () => {
  const precos = [['kit', 250], ['blusa', 145], ['calca', 105]].map(([opcao]) =>
    C.calcularPedido(pedido({ pessoas: [pessoa({ agasalho: { opcao, tamJaqueta: 'M', tamCalca: 'M' } })] })).total);
  assert.deepEqual(precos, [250, 145, 105]);
});

test('patrocínios somam ao total e a tabela fecha em 1330 com 11 espaços', () => {
  const p = C.calcularPedido(pedido({ patrocinios: [{ id: 'p1' }, { id: 'p8e' }], marca: 'X' }));
  assert.equal(p.total, 280);
  assert.equal(C.PATROCINIOS.length, 11);
  assert.equal(C.PATROCINIOS.reduce((s, x) => s + x.valor, 0), 1330);
});

test('parcelas dividem o total ao meio e sempre fecham', () => {
  assert.deepEqual(C.parcelas(245.5), [122.75, 122.75]);
  assert.deepEqual(C.parcelas(47), [23.5, 23.5]);
  const [a, b] = C.parcelas(94.01);
  assert.equal(a, 47.01);
  assert.equal(Math.round((a + b) * 100), 9401);
});

test('validarPedido aceita pedido válido', () => {
  assert.deepEqual(C.validarPedido(pedido({ pessoas: [pessoa({ novo: { opcao: 'kit', tamanho: 'M', tamCalcao: 'M' } })] })), []);
});

test('validarPedido rejeita entradas inválidas', () => {
  const ok = pessoa({ novo: { opcao: 'camiseta', tamanho: 'M' } });
  const casos = {
    semResponsavel: pedido({ responsavel: ' ', pessoas: [ok] }),
    telefoneCurto: pedido({ telefone: '1234', pessoas: [ok] }),
    vazio: pedido({}),
    pessoaSemProduto: pedido({ pessoas: [pessoa({})] }),
    agasalhoFeminino: pedido({ pessoas: [pessoa({ modelo: 'Feminino', agasalho: { opcao: 'blusa', tamJaqueta: 'M' } })] }),
    g2Feminino: pedido({ pessoas: [pessoa({ modelo: 'Feminino', novo: { opcao: 'camiseta', tamanho: 'G2' } })] }),
    kitSemCalcao: pedido({ pessoas: [pessoa({ novo: { opcao: 'kit', tamanho: 'M' } })] }),
    patrocinioInexistente: pedido({ patrocinios: [{ id: 'p99' }], marca: 'X' }),
    patrocinioRepetido: pedido({ patrocinios: [{ id: 'p1' }, { id: 'p1' }], marca: 'X' }),
    patrocinioSemMarca: pedido({ patrocinios: [{ id: 'p1' }] }),
    semNome: pedido({ pessoas: [pessoa({ nome: '', novo: { opcao: 'camiseta', tamanho: 'M' } })] }),
    qtdZero: pedido({ pessoas: [pessoa({ qtd: 0, novo: { opcao: 'camiseta', tamanho: 'M' } })] }),
  };
  for (const [nome, p] of Object.entries(casos)) {
    assert.ok(C.validarPedido(p).length > 0, nome + ' deveria ser rejeitado');
  }
});

test('Catalogo.gs é cópia idêntica de catalogo.js', () => {
  const raiz = path.join(__dirname, '..');
  assert.equal(fs.readFileSync(path.join(raiz, 'apps-script/Catalogo.gs'), 'utf8'),
    fs.readFileSync(path.join(raiz, 'catalogo.js'), 'utf8'));
});

test('pessoaVazia identifica cartão sem nome e sem produto', () => {
  assert.equal(C.pessoaVazia(pessoa({ nome: '', numero: '' })), true);
  assert.equal(C.pessoaVazia(pessoa({ nome: 'ANA' })), false);
  assert.equal(C.pessoaVazia(pessoa({ nome: '', novo: { opcao: 'camiseta', tamanho: 'M' } })), false);
});
