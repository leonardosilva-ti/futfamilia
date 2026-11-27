/* Monta as tabelas do Excel do painel a partir dos dados da planilha. */
var Tabelas = (function () {
  var MODELOS = [['Masculino', 'Masc'], ['Feminino', 'Fem'], ['Infantil', 'Infantil']];
  var COLS_UNIFORME = ['NOME', 'NÚMERO', 'TAMANHO', 'MODELO', 'TAM. CALÇÃO', 'VALOR'];

  function txt(v) { return String(v == null ? '' : v).trim(); }
  function ouHifen(v) { return txt(v) || '-'; }

  function repetir(item, linha) {
    var q = Math.max(1, parseInt(item['Qtd'], 10) || 1), out = [];
    for (var i = 0; i < q; i++) out.push(linha.slice());
    return out;
  }

  function dataBR(v) {
    var d = new Date(v);
    if (isNaN(d.getTime())) return txt(v);
    function z(n) { return ('0' + n).slice(-2); }
    return z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + z(d.getHours()) + ':' + z(d.getMinutes());
  }

  function uniforme(itens, produto, prefixo, sempre) {
    var tabs = [];
    MODELOS.forEach(function (m) {
      [['Kit completo', 'Kit'], ['Só camiseta', 'Camiseta']].forEach(function (o) {
        var linhas = [];
        itens.forEach(function (it) {
          if (it['Produto'] !== produto || it['Modelo'] !== m[0] || it['Opção'] !== o[0]) return;
          var calcao = o[1] === 'Kit' ? ouHifen(it['Tam. calção']) : '-';
          linhas = linhas.concat(repetir(it, [txt(it['Nome na camiseta']), ouHifen(it['Número']), txt(it['Tamanho']),
            m[0].toUpperCase(), calcao, Number(it['Valor unitário']) || 0]));
        });
        if (sempre || linhas.length) tabs.push({ aba: prefixo + ' - ' + o[1] + ' ' + m[1], colunas: COLS_UNIFORME, linhas: linhas });
      });
    });
    return tabs;
  }

  function centavos(v) { return Math.round((Number(v) || 0) * 100); }

  function pagoPorPedido(pagamentos) {
    var m = {};
    (pagamentos || []).forEach(function (p) {
      var id = txt(p['ID Pedido']);
      m[id] = (m[id] || 0) + centavos(p['Valor']);
    });
    Object.keys(m).forEach(function (k) { m[k] = m[k] / 100; });
    return m;
  }

  function situacaoPagamento(pedido, pago) {
    var c = centavos(pago);
    if (c <= 0) return 'Pendente';
    if (c >= centavos(pedido['Total'])) return 'Quitado';
    if (c >= centavos(pedido['Parcela 15/12'])) return '1ª parcela paga';
    return 'Parcial';
  }

  var OPCOES_INV = { 'Kit completo': 'kit', 'Só camiseta': 'camiseta', 'Só blusa': 'blusa', 'Só calça': 'calca' };
  var PRODUTOS_INV = { 'Uniforme novo': 'novo', 'Uniforme antigo': 'antigo', 'Agasalho': 'agasalho' };

  function semHifen(v) { var t = txt(v); return t === '-' ? '' : t; }

  // Linha da aba Itens -> "pessoa" no formato do formulário (para editar o pedido).
  function itemParaPessoa(it) {
    var p = {
      nome: txt(it['Nome na camiseta']), numero: semHifen(it['Número']), modelo: txt(it['Modelo']),
      qtd: parseInt(it['Qtd'], 10) || 1, novo: null, antigo: null, agasalho: null
    };
    var chave = PRODUTOS_INV[txt(it['Produto'])], opcao = OPCOES_INV[txt(it['Opção'])];
    if (chave === 'agasalho') p.agasalho = { opcao: opcao, tamJaqueta: semHifen(it['Tamanho']), tamCalca: semHifen(it['Tam. calção']) };
    else if (chave) p[chave] = { opcao: opcao, tamanho: semHifen(it['Tamanho']), tamCalcao: semHifen(it['Tam. calção']) };
    return p;
  }

  function montarTabelas(dados) {
    var itens = dados.itens || [];
    var tabs = uniforme(itens, 'Uniforme novo', 'Novo', true)
      .concat(uniforme(itens, 'Uniforme antigo', 'Antigo', false));

    var agasalho = [];
    itens.forEach(function (it) {
      if (it['Produto'] !== 'Agasalho') return;
      agasalho = agasalho.concat(repetir(it, [txt(it['Nome na camiseta']), ouHifen(it['Tamanho']),
        ouHifen(it['Tam. calção']), txt(it['Opção']), Number(it['Valor unitário']) || 0]));
    });
    if (agasalho.length) tabs.push({ aba: 'Agasalho', colunas: ['NOME', 'TAM. JAQUETA', 'TAM. CALÇA', 'OPÇÃO', 'VALOR'], linhas: agasalho });

    tabs.push({
      aba: 'Patrocínios',
      colunas: ['LOCAL', 'VALOR', 'MARCA', 'RESPONSÁVEL', 'TELEFONE', 'PEDIDO'],
      linhas: (dados.patrocinios || []).filter(function (p) { return txt(p['ID Pedido']); }).map(function (p) {
        return [txt(p['Local']), Number(p['Valor']) || 0, txt(p['Marca']), txt(p['Responsável']), txt(p['Telefone']), txt(p['ID Pedido'])];
      })
    });

    var pagos = pagoPorPedido(dados.pagamentos);
    var nomes = {};
    tabs.push({
      aba: 'Pedidos',
      colunas: ['PEDIDO', 'DATA', 'RESPONSÁVEL', 'TELEFONE', 'TOTAL', '15/12', '15/01', 'PAGO', 'FALTA', 'SITUAÇÃO'],
      linhas: (dados.pedidos || []).map(function (p) {
        var id = txt(p['ID']), pago = pagos[id] || 0, total = Number(p['Total']) || 0;
        nomes[id] = txt(p['Responsável']);
        return [id, dataBR(p['Data']), txt(p['Responsável']), txt(p['Telefone']),
          total, Number(p['Parcela 15/12']) || 0, Number(p['Parcela 15/01']) || 0,
          pago, Math.max(0, (centavos(total) - centavos(pago)) / 100), situacaoPagamento(p, pago)];
      })
    });

    tabs.push({
      aba: 'Pagamentos',
      colunas: ['PEDIDO', 'RESPONSÁVEL', 'DATA', 'VALOR', 'OBSERVAÇÃO'],
      linhas: (dados.pagamentos || []).map(function (p) {
        var id = txt(p['ID Pedido']);
        return [id, nomes[id] || '', dataBR(p['Data']), Number(p['Valor']) || 0, txt(p['Observação'])];
      })
    });
    return tabs;
  }

  return { montarTabelas: montarTabelas, dataBR: dataBR, pagoPorPedido: pagoPorPedido, situacaoPagamento: situacaoPagamento, itemParaPessoa: itemParaPessoa };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Tabelas;
