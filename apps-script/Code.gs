/**
 * FutFamília: API de pedidos de uniformes e patrocínios.
 *
 * Arquivos deste projeto Apps Script:
 *   Code.gs      (este)
 *   Catalogo.gs  (cópia de catalogo.js: preços, tamanhos e espaços)
 *
 * Primeira vez: rode inicializarPlanilha() e veja a senha do painel em
 * Execuções / Registro. Depois: Implantar > Nova implantação > App da Web
 * (Executar como: eu; Quem pode acessar: qualquer pessoa).
 */

var ABAS = {
  pedidos: {
    nome: 'Pedidos',
    colunas: ['ID', 'Data', 'Responsável', 'Telefone', 'Total', 'Parcela 15/12', 'Parcela 15/01', 'Observações'],
    texto: ['Telefone']
  },
  itens: {
    nome: 'Itens',
    colunas: ['ID Pedido', 'Data', 'Responsável', 'Telefone', 'Nome na camiseta', 'Número', 'Modelo',
      'Produto', 'Opção', 'Tamanho', 'Tam. calção', 'Qtd', 'Valor unitário', 'Valor total'],
    texto: ['Telefone', 'Número', 'Tamanho', 'Tam. calção']
  },
  patrocinios: {
    nome: 'Patrocínios',
    colunas: ['ID', 'Local', 'Valor', 'ID Pedido', 'Responsável', 'Telefone', 'Marca', 'Data'],
    texto: ['Telefone']
  },
  pagamentos: {
    nome: 'Pagamentos',
    colunas: ['ID', 'ID Pedido', 'Data', 'Valor', 'Observação'],
    texto: []
  }
};
var COL_PATRO_PEDIDO = 4; // coluna "ID Pedido" na aba Patrocínios

function inicializarPlanilha() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(ABAS).forEach(function (k) {
    var def = ABAS[k];
    var sh = ss.getSheetByName(def.nome) || ss.insertSheet(def.nome);
    sh.getRange(1, 1, 1, def.colunas.length).setValues([def.colunas]);
    sh.getRange(1, 1, 1, def.colunas.length).setFontWeight('bold');
    sh.setFrozenRows(1);
    def.texto.forEach(function (c) {
      sh.getRange(1, def.colunas.indexOf(c) + 1, sh.getMaxRows(), 1).setNumberFormat('@');
    });
  });

  var sp = ss.getSheetByName(ABAS.patrocinios.nome);
  var existentes = idsPatrocinios_(sp);
  Catalogo.PATROCINIOS.forEach(function (p) {
    if (existentes.indexOf(p.id) < 0) sp.appendRow([p.id, p.local, p.valor, '', '', '', '', '']);
  });

  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SENHA_PAINEL')) {
    props.setProperty('SENHA_PAINEL', gerarSenha_());
  }
  Logger.log('Planilha pronta. Senha do painel: ' + props.getProperty('SENHA_PAINEL'));
}

function trocarSenha(nova) {
  if (!nova || String(nova).length < 4) throw new Error('Use uma senha com pelo menos 4 caracteres.');
  PropertiesService.getScriptProperties().setProperty('SENHA_PAINEL', String(nova));
  Logger.log('Senha do painel alterada.');
}

function doGet(e) {
  var acao = e && e.parameter && e.parameter.acao;
  if (acao === 'patrocinios') return json_({ ok: true, reservados: reservados_(), agasalhos: totalAgasalhos_(), antigos: totalAntigos_() });
  return json_({ ok: true, servico: 'futfamilia' });
}

function doPost(e) {
  var corpo;
  try {
    corpo = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, erro: 'corpo_invalido' });
  }
  try {
    if (corpo.acao === 'pedido') return json_(registrarPedido_(corpo));
    if (corpo.acao === 'admin') return json_(painel_(corpo.senha));
    if (corpo.acao === 'salvarPix') return json_(salvarPix_(corpo));
    if (corpo.acao === 'editarPedido') return json_(editarPedido_(corpo));
    if (corpo.acao === 'consultarPedido') return json_(consultarPedido_(corpo));
    if (corpo.acao === 'editarMeuPedido') return json_(editarMeuPedido_(corpo));
    if (corpo.acao === 'salvarConfig') return json_(salvarConfig_(corpo));
    if (corpo.acao === 'registrarPagamento') return json_(registrarPagamento_(corpo));
    if (corpo.acao === 'removerPagamento') return json_(removerPagamento_(corpo.senha, corpo.id));
    return json_({ ok: false, erro: 'acao_desconhecida' });
  } catch (err) {
    return json_({ ok: false, erro: 'interno', mensagem: String(err && err.message || err) });
  }
}

function registrarPedido_(pedido) {
  var mensagens = Catalogo.validarPedido(pedido);
  if (mensagens.length) return { ok: false, erro: 'validacao', mensagens: mensagens };

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sp = ss.getSheetByName(ABAS.patrocinios.nome);
    var ocupados = reservados_();
    var conflito = (pedido.patrocinios || []).map(function (s) { return s.id; })
      .filter(function (id) { return ocupados.indexOf(id) >= 0; });
    if (conflito.length) return { ok: false, erro: 'patrocinio_indisponivel', ids: conflito };

    var calc = Catalogo.calcularPedido(pedido);
    var sPed = ss.getSheetByName(ABAS.pedidos.nome);
    var id = proximoId_(sPed, 'FF');
    var agora = new Date();
    var resp = String(pedido.responsavel).trim();
    var tel = String(pedido.telefone).trim();

    sPed.appendRow([id, agora, resp, tel, calc.total, calc.parcela1, calc.parcela2,
      String(pedido.observacoes || '').trim()]);

    var sIt = ss.getSheetByName(ABAS.itens.nome);
    calc.linhas.forEach(function (l) { sIt.appendRow(linhaItem_(id, agora, resp, tel, l)); });

    if (calc.patrocinios.length) {
      var ids = idsPatrocinios_(sp);
      var marca = String(pedido.marca).trim();
      calc.patrocinios.forEach(function (p) {
        var linha = ids.indexOf(p.id) + 2;
        sp.getRange(linha, COL_PATRO_PEDIDO, 1, 5).setValues([[id, resp, tel, marca, agora]]);
      });
    }
    var pix = infoPix_();
    return { ok: true, id: id, total: calc.total, parcela1: calc.parcela1, parcela2: calc.parcela2,
      pix: pix.pix, pixBanco: pix.pixBanco, pixNome: pix.pixNome };
  } finally {
    lock.releaseLock();
  }
}

// Unidades de um produto (qualquer opção) somando todos os pedidos.
function totalProduto_(produto) {
  return lerAba_(ABAS.itens).reduce(function (s, it) {
    return s + (it['Produto'] === produto ? (Number(it['Qtd']) || 0) : 0);
  }, 0);
}
function totalAgasalhos_() { return totalProduto_('Agasalho'); }
function totalAntigos_() { return totalProduto_('Uniforme antigo'); }

function senhaOk_(senha) {
  var certa = PropertiesService.getScriptProperties().getProperty('SENHA_PAINEL');
  return !!certa && String(senha) === certa;
}

function chavePix_() {
  return PropertiesService.getScriptProperties().getProperty('CHAVE_PIX') || '';
}

function painel_(senha) {
  if (!senhaOk_(senha)) return { ok: false, erro: 'senha' };
  return {
    ok: true,
    pedidos: lerAba_(ABAS.pedidos),
    itens: lerAba_(ABAS.itens),
    patrocinios: lerAba_(ABAS.patrocinios),
    pagamentos: lerAba_(ABAS.pagamentos),
    agasalhosTotal: totalAgasalhos_(),
    antigosTotal: totalAntigos_(),
    config: config_()
  };
}

function limpo_(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }

// Dados do PIX para as telas: { pix, pixBanco, pixNome }
function infoPix_() {
  var props = PropertiesService.getScriptProperties();
  return { pix: chavePix_(), pixBanco: props.getProperty('PIX_BANCO') || '', pixNome: props.getProperty('PIX_NOME') || '' };
}

function salvarPix_(corpo) {
  if (!senhaOk_(corpo.senha)) return { ok: false, erro: 'senha' };
  var props = PropertiesService.getScriptProperties();
  var chave = limpo_(corpo.pix, 200), banco = limpo_(corpo.banco, 100), nome = limpo_(corpo.nome, 100);
  props.setProperty('CHAVE_PIX', chave);
  props.setProperty('PIX_BANCO', banco);
  props.setProperty('PIX_NOME', nome);
  return { ok: true, pix: chave, banco: banco, nome: nome };
}

function config_() {
  var i = infoPix_();
  return { pix: i.pix, pixBanco: i.pixBanco, pixNome: i.pixNome, edicaoCliente: edicaoCliente_() };
}

function lerAba_(def) {
  var sh = aba_(def);
  var n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, def.colunas.length).getValues().map(function (l) {
    var o = {};
    def.colunas.forEach(function (c, i) { o[c] = l[i]; });
    return o;
  });
}

function proximoId_(sh, prefixo) {
  var n = sh.getLastRow() - 1, maior = 0;
  var re = new RegExp('^' + prefixo + '-(\\d+)$');
  if (n > 0) {
    sh.getRange(2, 1, n, 1).getValues().forEach(function (l) {
      var m = re.exec(String(l[0]));
      if (m) maior = Math.max(maior, parseInt(m[1], 10));
    });
  }
  return prefixo + '-' + ('000' + (maior + 1)).slice(-4);
}

// Devolve a aba; cria com cabeçalho se ainda não existir (planilhas antigas).
function aba_(def) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(def.nome);
  if (!sh) {
    sh = ss.insertSheet(def.nome);
    sh.getRange(1, 1, 1, def.colunas.length).setValues([def.colunas]);
    sh.getRange(1, 1, 1, def.colunas.length).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function linhaDoId_(sh, id) {
  var n = sh.getLastRow() - 1;
  if (n < 1) return -1;
  var ids = sh.getRange(2, 1, n, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return -1;
}

function linhaItem_(id, data, resp, tel, l) {
  return [id, data, resp, tel, String(l.nome).trim().toUpperCase(), String(l.numero), l.modelo,
    l.produto, l.opcao, l.tamanho, l.tamCalcao, l.qtd, l.unit, l.total];
}

function comLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function editarPedido_(corpo) {
  if (!senhaOk_(corpo.senha)) return { ok: false, erro: 'senha' };
  var id = String(corpo.id || '').trim();
  return comLock_(function () {
    if (linhaDoId_(aba_(ABAS.pedidos), id) < 0) return { ok: false, erro: 'pedido_inexistente' };
    return aplicarEdicao_(id, corpo.pedido || {});
  });
}

// Substitui dados, itens e patrocínios do pedido. Chamar com o lock já obtido.
function aplicarEdicao_(id, pedido) {
  var mensagens = Catalogo.validarPedido(pedido);
  var sPed = aba_(ABAS.pedidos);
  var linha = linhaDoId_(sPed, id);
  if (mensagens.length) return { ok: false, erro: 'validacao', mensagens: mensagens };

  var sp = aba_(ABAS.patrocinios);
  var nP = sp.getLastRow() - 1;
  var patros = nP > 0 ? sp.getRange(2, 1, nP, COL_PATRO_PEDIDO).getValues() : [];
  var novos = (pedido.patrocinios || []).map(function (x) { return x.id; });
  var conflito = patros.filter(function (l) {
    var dono = String(l[COL_PATRO_PEDIDO - 1]).trim();
    return novos.indexOf(String(l[0])) >= 0 && dono !== '' && dono !== id;
  }).map(function (l) { return String(l[0]); });
  if (conflito.length) return { ok: false, erro: 'patrocinio_indisponivel', ids: conflito };

  var calc = Catalogo.calcularPedido(pedido);
  var data = sPed.getRange(linha, 2, 1, 1).getValues()[0][0];
  var resp = String(pedido.responsavel).trim();
  var tel = String(pedido.telefone).trim();
  sPed.getRange(linha, 3, 1, 6).setValues([[resp, tel, calc.total, calc.parcela1, calc.parcela2,
    String(pedido.observacoes || '').trim()]]);

  var sIt = aba_(ABAS.itens);
  var nI = sIt.getLastRow() - 1;
  if (nI > 0) {
    var ids = sIt.getRange(2, 1, nI, 1).getValues();
    for (var i = ids.length - 1; i >= 0; i--) if (String(ids[i][0]) === id) sIt.deleteRow(i + 2);
  }
  calc.linhas.forEach(function (l) { sIt.appendRow(linhaItem_(id, data, resp, tel, l)); });

  var marca = String(pedido.marca || '').trim();
  var agora = new Date();
  patros.forEach(function (l, i) {
    var pid = String(l[0]), dono = String(l[COL_PATRO_PEDIDO - 1]).trim();
    var range = sp.getRange(i + 2, COL_PATRO_PEDIDO, 1, 5);
    if (novos.indexOf(pid) >= 0) {
      var dataReserva = dono === id ? sp.getRange(i + 2, COL_PATRO_PEDIDO + 4, 1, 1).getValues()[0][0] : agora;
      range.setValues([[id, resp, tel, marca, dataReserva]]);
    } else if (dono === id) {
      range.setValues([['', '', '', '', '']]);
    }
  });
  return { ok: true, id: id, total: calc.total, parcela1: calc.parcela1, parcela2: calc.parcela2 };
}

// ---------- área do cliente ----------
function soDigitos_(v) { return String(v == null ? '' : v).replace(/\D/g, ''); }

function edicaoCliente_() {
  return PropertiesService.getScriptProperties().getProperty('EDICAO_CLIENTE') !== 'nao';
}

// Linha do pedido se número e telefone conferem; -1 caso contrário.
function pedidoDoCliente_(id, telefone) {
  var sPed = aba_(ABAS.pedidos);
  var linha = linhaDoId_(sPed, String(id || '').trim().toUpperCase());
  if (linha < 0) return -1;
  var tel = sPed.getRange(linha, 4, 1, 1).getValues()[0][0];
  var dado = soDigitos_(telefone);
  return dado.length >= 10 && soDigitos_(tel) === dado ? linha : -1;
}

function filtrarPor_(lista, campo, id) {
  return lista.filter(function (x) { return String(x[campo]) === id; });
}

// Esconde o meio do telefone: (11) 98888-7777 -> (11) •••••-7777
function mascararTelefone_(tel) {
  var d = soDigitos_(tel);
  if (d.length < 6) return '•••';
  return '(' + d.slice(0, 2) + ') •••••-' + d.slice(-4);
}

function detalhesPedido_(id, acesso) {
  var pedido = filtrarPor_(lerAba_(ABAS.pedidos), 'ID', id)[0];
  var pagamentos = filtrarPor_(lerAba_(ABAS.pagamentos), 'ID Pedido', id);
  var pago = Math.round(pagamentos.reduce(function (s, p) { return s + (Number(p['Valor']) || 0); }, 0) * 100) / 100;
  var completo = acesso === 'completo';
  if (!completo) pedido['Telefone'] = mascararTelefone_(pedido['Telefone']);
  var pix = infoPix_();
  return {
    ok: true,
    acesso: acesso,
    pedido: pedido,
    itens: filtrarPor_(lerAba_(ABAS.itens), 'ID Pedido', id),
    patrocinios: filtrarPor_(lerAba_(ABAS.patrocinios), 'ID Pedido', id).map(function (p) {
      return { ID: p['ID'], Local: p['Local'], Valor: p['Valor'], 'ID Pedido': p['ID Pedido'], Marca: p['Marca'] };
    }),
    pagamentos: pagamentos.map(function (p) { return { Data: p['Data'], Valor: p['Valor'] }; }),
    pago: pago,
    pix: pix.pix,
    pixBanco: pix.pixBanco,
    pixNome: pix.pixNome,
    edicaoLiberada: completo && edicaoCliente_(),
    agasalhosTotal: totalAgasalhos_(),
    antigosTotal: totalAntigos_()
  };
}

// Aceita número + telefone (acesso completo), só telefone (completo; lista se houver vários)
// ou só número (somente leitura, telefone mascarado).
function consultarPedido_(corpo) {
  var id = String(corpo.id || '').trim().toUpperCase();
  var tel = soDigitos_(corpo.telefone);
  if (id && tel) {
    return pedidoDoCliente_(id, tel) < 0 ? { ok: false, erro: 'nao_encontrado' } : detalhesPedido_(id, 'completo');
  }
  if (tel) {
    if (tel.length < 10) return { ok: false, erro: 'nao_encontrado' };
    var meus = lerAba_(ABAS.pedidos).filter(function (p) { return soDigitos_(p['Telefone']) === tel; });
    if (!meus.length) return { ok: false, erro: 'nao_encontrado' };
    if (meus.length === 1) return detalhesPedido_(String(meus[0]['ID']), 'completo');
    return { ok: true, lista: meus.map(function (p) {
      return { ID: p['ID'], Data: p['Data'], 'Responsável': p['Responsável'], Total: p['Total'] };
    }) };
  }
  if (id) {
    return linhaDoId_(aba_(ABAS.pedidos), id) < 0 ? { ok: false, erro: 'nao_encontrado' } : detalhesPedido_(id, 'leitura');
  }
  return { ok: false, erro: 'nao_encontrado' };
}

function editarMeuPedido_(corpo) {
  return comLock_(function () {
    if (pedidoDoCliente_(corpo.id, corpo.telefone) < 0) return { ok: false, erro: 'nao_encontrado' };
    if (!edicaoCliente_()) return { ok: false, erro: 'edicao_bloqueada' };
    var id = String(corpo.id).trim().toUpperCase();
    var pedido = corpo.pedido || {};
    // O cliente não altera patrocínio: mantém os espaços e a marca atuais.
    var meus = filtrarPor_(lerAba_(ABAS.patrocinios), 'ID Pedido', id);
    pedido.patrocinios = meus.map(function (p) { return { id: String(p['ID']) }; });
    pedido.marca = meus.length ? String(meus[0]['Marca'] || '') : '';
    return aplicarEdicao_(id, pedido);
  });
}

function salvarConfig_(corpo) {
  if (!senhaOk_(corpo.senha)) return { ok: false, erro: 'senha' };
  if (typeof corpo.edicaoCliente === 'boolean') {
    PropertiesService.getScriptProperties().setProperty('EDICAO_CLIENTE', corpo.edicaoCliente ? 'sim' : 'nao');
  }
  return { ok: true, config: config_() };
}

function registrarPagamento_(corpo) {
  if (!senhaOk_(corpo.senha)) return { ok: false, erro: 'senha' };
  var valor = Math.round(Number(corpo.valor) * 100) / 100;
  if (!isFinite(valor) || valor <= 0) return { ok: false, erro: 'valor_invalido' };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sPed = aba_(ABAS.pedidos);
    var pedido = String(corpo.pedido || '').trim();
    if (linhaDoId_(sPed, pedido) < 0) return { ok: false, erro: 'pedido_inexistente' };
    var sPag = aba_(ABAS.pagamentos);
    var linha = [proximoId_(sPag, 'PG'), pedido, new Date(), valor, String(corpo.obs || '').trim().slice(0, 200)];
    sPag.appendRow(linha);
    var pag = {};
    ABAS.pagamentos.colunas.forEach(function (c, i) { pag[c] = linha[i]; });
    return { ok: true, pagamento: pag };
  } finally {
    lock.releaseLock();
  }
}

function removerPagamento_(senha, id) {
  if (!senhaOk_(senha)) return { ok: false, erro: 'senha' };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sPag = aba_(ABAS.pagamentos);
    var linha = linhaDoId_(sPag, id);
    if (linha < 0) return { ok: false, erro: 'pagamento_inexistente' };
    sPag.deleteRow(linha);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function idsPatrocinios_(sp) {
  var n = sp.getLastRow() - 1;
  if (n < 1) return [];
  return sp.getRange(2, 1, n, 1).getValues().map(function (l) { return String(l[0]); });
}

function reservados_() {
  var sp = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABAS.patrocinios.nome);
  var n = sp.getLastRow() - 1;
  if (n < 1) return [];
  return sp.getRange(2, 1, n, COL_PATRO_PEDIDO).getValues()
    .filter(function (l) { return String(l[COL_PATRO_PEDIDO - 1]).trim() !== ''; })
    .map(function (l) { return String(l[0]); });
}

function gerarSenha_() {
  var chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  var s = '';
  for (var i = 0; i < 8; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
  return s;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
