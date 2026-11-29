/* Catálogo FutFamília: preços, tamanhos, patrocínios e cálculo.
 * Fonte única usada pelo site, pelo painel e pelo Apps Script.
 * apps-script/Catalogo.gs deve ser uma cópia idêntica deste arquivo. */
var Catalogo = (function () {
  var MODELOS = ['Masculino', 'Feminino', 'Infantil'];

  var PRODUTOS = {
    novo: { nome: 'Uniforme novo', opcoes: { kit: 94, camiseta: 47 } },
    antigo: { nome: 'Uniforme antigo', opcoes: { camiseta: 47 } }, // só camiseta
    agasalho: { nome: 'Agasalho', opcoes: { kit: 250, blusa: 145, calca: 105 } }
  };

  var NOMES_OPCOES = {
    kit: 'Kit completo', camiseta: 'Só camiseta',
    blusa: 'Só blusa', calca: 'Só calça'
  };

  var ADICIONAL_TAMANHO = { G2: 12, G3: 12 };

  function tab(colunas, linhas) {
    return { colunas: colunas, linhas: linhas.map(function (l) { return { t: l[0], m: l.slice(1) }; }) };
  }
  var AL = ['Altura', 'Largura'];
  var LC = ['Largura', 'Comprimento'];

  var TAMANHOS = {
    camiseta: {
      Masculino: tab(AL, [['PP', 67, 45], ['P', 71, 48], ['M', 74, 52], ['G', 78, 55], ['GG', 82, 63], ['EXG', 85, 67], ['G2', 86, 70], ['G3', 86, 74]]),
      Feminino: tab(AL, [['PP FEM', 60, 40], ['P FEM', 62, 42], ['M FEM', 64, 44], ['G FEM', 66, 47], ['GG FEM', 68, 49], ['EXG FEM', 68, 51]]),
      Infantil: tab(AL, [['2 anos', 40, 30], ['4 anos', 45, 32], ['6 anos', 48, 34], ['8 anos', 51, 37], ['10 anos', 55, 38], ['12 anos', 58, 40], ['14 anos', 61, 42]])
    },
    calcao: {
      Masculino: tab(AL, [['PP', 35, 48], ['P', 37, 51], ['M', 40, 54], ['G', 42, 57], ['GG', 44, 60], ['EXG', 46, 63]]),
      Feminino: tab(['Largura 1', 'Largura 2', 'Altura'], [['PP', 31, 47, 27], ['P', 32, 48, 29], ['M', 33, 49, 30], ['G', 35, 51, 31], ['GG', 37, 52, 33], ['EXG', 39, 53, 35]]),
      Infantil: tab([], [['2 anos'], ['4 anos'], ['6 anos'], ['8 anos'], ['10 anos'], ['12 anos'], ['14 anos']])
    },
    jaqueta: tab(LC, [['P', 58, 74], ['M', 60, 76], ['G', 62, 82], ['GG', 64, 84], ['EXG', 68, 88]]),
    calca: tab(LC, [['P', 51, 106], ['M', 53, 108], ['G', 55, 110], ['GG', 57, 112], ['EXG', 60, 115]])
  };

  var OBS = {
    uniforme: 'Medidas em cm. Podem sofrer alterações de até 2,5 cm para mais ou para menos.',
    calcaoFeminino: 'Largura 1 = cós relaxado, sem esticar. Largura 2 = cós esticado. Altura = do cós até a barra.',
    calcaoInfantil: 'Calção infantil segue a mesma idade da camiseta.',
    agasalho: 'Medidas em cm. Pode ocorrer variação de 1,5 cm para mais ou para menos.',
    adicional: 'Tamanhos G2 e G3 têm adicional de R$ 12,00 por unidade.'
  };

  // x, y = centro em % da imagem (1040x953); w, h = tamanho em %.
  var PATROCINIOS = [
    { id: 'p1', local: 'Peito (master)', valor: 200, x: 24.8, y: 31.6, w: 20.2, h: 6.5 },
    { id: 'p2', local: 'Costas superior', valor: 160, x: 73.3, y: 15.2, w: 20.2, h: 6.5 },
    { id: 'p3', local: 'Barriga', valor: 150, x: 24.8, y: 45.2, w: 20.2, h: 6.5 },
    { id: 'p4', local: 'Costas inferior', valor: 140, x: 73.3, y: 57.0, w: 20.2, h: 6.5 },
    { id: 'p5', local: 'Barra frontal', valor: 120, x: 24.8, y: 58.9, w: 20.2, h: 6.5 },
    { id: 'p6e', local: 'Manga esquerda', valor: 110, x: 6.3, y: 21.7, w: 6.5, h: 5.5 },
    { id: 'p6d', local: 'Manga direita', valor: 110, x: 43.5, y: 21.7, w: 6.5, h: 5.5 },
    { id: 'p7e', local: 'Ombro esquerdo', valor: 90, x: 14.2, y: 11.9, w: 6.5, h: 5.5 },
    { id: 'p7d', local: 'Ombro direito', valor: 90, x: 35.8, y: 11.0, w: 6.5, h: 5.5 },
    { id: 'p8e', local: 'Calção esquerdo', valor: 80, x: 61.2, y: 89.7, w: 8.4, h: 6.0 },
    { id: 'p8d', local: 'Calção direito', valor: 80, x: 85.5, y: 89.7, w: 8.4, h: 6.0 }
  ];

  var PARCELAS = ['15/12', '15/01'];

  function nomesTamanhos(t) { return t.linhas.map(function (l) { return l.t; }); }
  function temTamanho(t, nome) { return nomesTamanhos(t).indexOf(nome) >= 0; }
  function centavos(v) { return Math.round(v * 100); }

  function parcelas(total) {
    var c = centavos(total);
    var p1 = Math.ceil(c / 2);
    return [p1 / 100, (c - p1) / 100];
  }

  function patrocinioPorId(id) {
    for (var i = 0; i < PATROCINIOS.length; i++) if (PATROCINIOS[i].id === id) return PATROCINIOS[i];
    return null;
  }

  function qtdDe(p) { var q = parseInt(p.qtd, 10); return isNaN(q) ? 0 : q; }

  function calcularItem(p) {
    var qtd = qtdDe(p), linhas = [];
    ['novo', 'antigo'].forEach(function (chave) {
      var e = p[chave];
      if (!e || !e.opcao) return;
      var unit = PRODUTOS[chave].opcoes[e.opcao] + (p.modelo === 'Masculino' ? (ADICIONAL_TAMANHO[e.tamanho] || 0) : 0);
      linhas.push({
        produto: PRODUTOS[chave].nome, opcao: NOMES_OPCOES[e.opcao],
        tamanho: e.tamanho || '', tamCalcao: e.opcao === 'kit' ? (e.tamCalcao || '') : '-',
        qtd: qtd, unit: unit, total: unit * qtd
      });
    });
    var a = p.agasalho;
    if (a && a.opcao) {
      var u = PRODUTOS.agasalho.opcoes[a.opcao];
      linhas.push({
        produto: PRODUTOS.agasalho.nome, opcao: NOMES_OPCOES[a.opcao],
        tamanho: a.opcao === 'calca' ? '-' : (a.tamJaqueta || ''),
        tamCalcao: a.opcao === 'blusa' ? '-' : (a.tamCalca || ''),
        qtd: qtd, unit: u, total: u * qtd
      });
    }
    return linhas;
  }

  function calcularPedido(pedido) {
    var linhas = [], total = 0;
    (pedido.pessoas || []).forEach(function (p) {
      calcularItem(p).forEach(function (l) {
        l.nome = p.nome; l.numero = p.numero || ''; l.modelo = p.modelo;
        linhas.push(l); total += l.total;
      });
    });
    var patros = [];
    (pedido.patrocinios || []).forEach(function (s) {
      var x = patrocinioPorId(s.id);
      if (x) { patros.push({ id: x.id, local: x.local, valor: x.valor }); total += x.valor; }
    });
    var ps = parcelas(total);
    return { linhas: linhas, patrocinios: patros, total: total, parcela1: ps[0], parcela2: ps[1] };
  }

  function pessoaVazia(p) {
    return !texto(p.nome) && !texto(p.numero) &&
      !(p.novo && p.novo.opcao) && !(p.antigo && p.antigo.opcao) && !(p.agasalho && p.agasalho.opcao);
  }

  function texto(v) { return String(v == null ? '' : v).trim(); }

  function validarPedido(pedido) {
    var erros = [];
    if (!texto(pedido.responsavel)) erros.push('Informe seu nome.');
    if (texto(pedido.telefone).replace(/\D/g, '').length < 10) erros.push('Informe um telefone com DDD.');
    var pessoas = pedido.pessoas || [], patros = pedido.patrocinios || [];
    if (!pessoas.length && !patros.length) erros.push('Adicione pelo menos uma pessoa ou um patrocínio.');

    pessoas.forEach(function (p, i) {
      var q = 'Pessoa ' + (i + 1) + ': ';
      if (!texto(p.nome)) erros.push(q + 'informe o nome na camiseta.');
      if (MODELOS.indexOf(p.modelo) < 0) { erros.push(q + 'escolha o modelo.'); return; }
      var qtd = qtdDe(p);
      if (qtd < 1 || qtd > 20) erros.push(q + 'quantidade deve ser entre 1 e 20.');
      if (texto(p.numero) && !/^\d{1,3}$/.test(texto(p.numero))) erros.push(q + 'número deve ter até 3 dígitos.');
      var algum = false;
      ['novo', 'antigo'].forEach(function (chave) {
        var e = p[chave];
        if (!e || !e.opcao) return;
        algum = true;
        var nome = PRODUTOS[chave].nome.toLowerCase();
        if (!(e.opcao in PRODUTOS[chave].opcoes)) { erros.push(q + 'opção inválida no ' + nome + '.'); return; }
        if (!temTamanho(TAMANHOS.camiseta[p.modelo], e.tamanho)) erros.push(q + 'escolha o tamanho da camiseta (' + nome + ').');
        if (e.opcao === 'kit' && !temTamanho(TAMANHOS.calcao[p.modelo], e.tamCalcao)) erros.push(q + 'escolha o tamanho do calção (' + nome + ').');
      });
      var a = p.agasalho;
      if (a && a.opcao) {
        algum = true;
        if (p.modelo !== 'Masculino') erros.push(q + 'agasalho disponível só no modelo masculino.');
        else if (!(a.opcao in PRODUTOS.agasalho.opcoes)) erros.push(q + 'opção de agasalho inválida.');
        else {
          if (a.opcao !== 'calca' && !temTamanho(TAMANHOS.jaqueta, a.tamJaqueta)) erros.push(q + 'escolha o tamanho da jaqueta.');
          if (a.opcao !== 'blusa' && !temTamanho(TAMANHOS.calca, a.tamCalca)) erros.push(q + 'escolha o tamanho da calça.');
        }
      }
      if (!algum) erros.push(q + 'escolha pelo menos um produto.');
    });

    var vistos = {};
    patros.forEach(function (s) {
      if (!patrocinioPorId(s.id)) erros.push('Espaço de patrocínio inválido.');
      else if (vistos[s.id]) erros.push('Espaço de patrocínio repetido.');
      vistos[s.id] = true;
    });
    if (patros.length && !texto(pedido.marca)) erros.push('Informe o nome da marca do patrocínio.');
    return erros;
  }

  function moeda(v) {
    return 'R$ ' + (Number(v) || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  return {
    MODELOS: MODELOS, PRODUTOS: PRODUTOS, NOMES_OPCOES: NOMES_OPCOES, TAMANHOS: TAMANHOS, OBS: OBS,
    PATROCINIOS: PATROCINIOS, PARCELAS: PARCELAS, ADICIONAL_TAMANHO: ADICIONAL_TAMANHO,
    nomesTamanhos: nomesTamanhos, parcelas: parcelas, patrocinioPorId: patrocinioPorId,
    pessoaVazia: pessoaVazia, calcularItem: calcularItem, calcularPedido: calcularPedido, validarPedido: validarPedido, moeda: moeda
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Catalogo;
