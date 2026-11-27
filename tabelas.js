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

    tabs.push({
      aba: 'Pedidos',
      colunas: ['PEDIDO', 'DATA', 'RESPONSÁVEL', 'TELEFONE', 'TOTAL', '15/12', '15/01'],
      linhas: (dados.pedidos || []).map(function (p) {
        return [txt(p['ID']), dataBR(p['Data']), txt(p['Responsável']), txt(p['Telefone']),
          Number(p['Total']) || 0, Number(p['Parcela 15/12']) || 0, Number(p['Parcela 15/01']) || 0];
      })
    });
    return tabs;
  }

  return { montarTabelas: montarTabelas, dataBR: dataBR };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Tabelas;
