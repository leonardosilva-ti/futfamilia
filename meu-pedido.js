(function () {
  var C = Catalogo;
  var $ = function (s) { return document.querySelector(s); };
  var acesso = null; // { id, telefone }
  var dados = null;  // resposta de consultarPedido

  function el(tag, attrs, filhos) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') e.textContent = attrs[k]; else if (k === 'class') e.className = attrs[k]; else e.setAttribute(k, attrs[k]);
    });
    (filhos || []).forEach(function (f) { if (f) e.appendChild(f); });
    return e;
  }
  function guardar(v) { try { localStorage.setItem('ff-meu-pedido', JSON.stringify(v)); } catch (e) { /* sem storage */ } }
  function lembrado() { try { return JSON.parse(localStorage.getItem('ff-meu-pedido') || 'null'); } catch (e) { return null; } }
  function esquecer() { try { localStorage.removeItem('ff-meu-pedido'); } catch (e) { /* sem storage */ } }

  function api(corpo) {
    return fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(corpo) })
      .then(function (r) { return r.json(); });
  }

  function mascaraTel(input) {
    input.addEventListener('input', function () {
      var d = input.value.replace(/\D/g, '').slice(0, 11), s = d;
      if (d.length > 2) s = '(' + d.slice(0, 2) + ') ' + d.slice(2);
      if (d.length > 7) s = '(' + d.slice(0, 2) + ') ' + d.slice(2, d.length - 4) + '-' + d.slice(-4);
      input.value = s;
    });
  }

  function linkWhats(texto) {
    if (typeof WHATSAPP === 'undefined' || !WHATSAPP) return '';
    return 'https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(texto);
  }

  // ---------- entrar ----------
  function mostrarLista(lista, telefone) {
    var box = $('#lista-pedidos');
    box.innerHTML = '';
    lista.forEach(function (p) {
      var b = el('button', { type: 'button', class: 'item-pedido' }, [
        el('span', {}, [el('strong', { text: p.ID }), el('small', { text: Tabelas.dataBR(p.Data).slice(0, 10) + ' · ' + p['Responsável'] })]),
        el('b', { text: C.moeda(p.Total) })
      ]);
      b.addEventListener('click', function () { entrar(String(p.ID), telefone); });
      box.appendChild(b);
    });
    $('#entrar').hidden = true;
    $('#area').hidden = true;
    $('#escolher').hidden = false;
  }

  function entrar(id, telefone) {
    var erro = $('#entrar-erro');
    erro.hidden = true;
    id = String(id || '').trim();
    telefone = String(telefone || '').trim();
    if (!id && !telefone) { erro.textContent = 'Informe o número do pedido ou o telefone.'; erro.hidden = false; return; }
    if (!API_URL) { erro.textContent = 'O site ainda não está ligado à planilha.'; erro.hidden = false; return; }
    var btn = $('#btn-entrar');
    btn.disabled = true;
    btn.textContent = 'Buscando…';
    return api({ acao: 'consultarPedido', id: id, telefone: telefone }).then(function (d) {
      if (!d.ok) {
        erro.textContent = d.erro === 'nao_encontrado'
          ? (id && telefone ? 'Esse número de pedido não confere com esse telefone.'
            : id ? 'Não encontramos o pedido ' + id.toUpperCase() + '. Confira o número (ex.: FF-0007).'
            : 'Não encontramos pedidos com esse telefone. Confira o número com DDD.')
          : 'Não foi possível buscar agora. Tente de novo.';
        erro.hidden = false;
        $('#entrar').hidden = false;
        $('#area').hidden = true;
        esquecer();
        return;
      }
      if (d.lista) { mostrarLista(d.lista, telefone); return; }
      acesso = { id: String(d.pedido.ID), telefone: d.acesso === 'completo' ? telefone : '' };
      guardar(acesso);
      dados = d;
      $('#escolher').hidden = true;
      $('#entrar').hidden = true;
      $('#area').hidden = false;
      mostrar();
    }).catch(function () {
      erro.textContent = 'Sem conexão. Verifique a internet e tente de novo.';
      erro.hidden = false;
    }).then(function () { btn.disabled = false; btn.textContent = 'Ver meu pedido'; });
  }

  function preencherDadosPix(dl, banco, nome) {
    dl.innerHTML = '';
    [['Instituição', banco], ['Nome', nome]].forEach(function (par) {
      if (!String(par[1] || '').trim()) return;
      dl.appendChild(el('dt', { text: par[0] }));
      dl.appendChild(el('dd', { text: String(par[1]).trim() }));
    });
    dl.hidden = !dl.children.length;
  }

  // ---------- visualizar ----------
  function descricao(p) {
    var l = C.calcularItem(p)[0];
    if (!l) return null;
    var tam = [];
    if (l.tamanho && l.tamanho !== '-') tam.push((p.agasalho ? 'Jaqueta ' : 'Camiseta ') + l.tamanho);
    if (l.tamCalcao && l.tamCalcao !== '-') tam.push((p.agasalho ? 'Calça ' : p.modelo === 'Feminino' ? 'Shorts ' : 'Calção ') + l.tamCalcao);
    var quem = p.nome + (p.numero ? ' #' + p.numero : '');
    return {
      titulo: (l.qtd > 1 ? l.qtd + '× ' : '') + l.produto + ' · ' + l.opcao,
      detalhe: [p.agasalho ? null : p.modelo, quem].concat(tam).filter(Boolean).join(' · ')
    };
  }

  // Mínimo de produção: só aparece enquanto o total (de todos os pedidos) estiver abaixo do mínimo.
  function avisoMinimo(box, temProduto, totalPedidos, minimo, nome, unidades) {
    var conhecido = typeof totalPedidos === 'number';
    var total = conhecido ? totalPedidos : 0;
    box.hidden = !temProduto || (conhecido && total >= minimo);
    if (box.hidden) return;
    box.className = 'aviso-minimo';
    box.innerHTML = '';
    box.appendChild(el('p', { text: nome + ' só será produzido se tivermos no mínimo ' + minimo + ' ' + unidades + ' no total, somando os pedidos de todo mundo.' }));
    if (!conhecido) return;
    box.appendChild(el('strong', { text: 'Até agora: ' + total + ' de ' + minimo + '. Faltam ' + (minimo - total) + ' para atingir o mínimo.' }));
    var barra = el('div', { class: 'barra-minimo' }, [el('i')]);
    barra.firstChild.style.width = Math.round(total / minimo * 100) + '%';
    box.appendChild(barra);
  }
  function mostrar() {
    var M = C.moeda, p = dados.pedido;
    var total = Number(p['Total']) || 0, pago = Number(dados.pago) || 0;
    var falta = Math.max(0, Math.round((total - pago) * 100) / 100);
    var sit = Tabelas.situacaoPagamento(p, pago);
    $('#mp-id').textContent = acesso.id;
    $('#mp-sit').textContent = sit;
    $('#mp-sit').className = 'selo selo-' + sit.split(' ')[0];
    $('#mp-quem').textContent = p['Responsável'] + ' · ' + p['Telefone'];
    $('#mp-total').textContent = M(total);
    $('#mp-pago').textContent = M(pago);
    $('#mp-falta').textContent = falta > 0 ? M(falta) : 'Quitado ✓';
    $('#mp-barra').style.width = (total > 0 ? Math.min(100, Math.round(pago / total * 100)) : 0) + '%';
    $('#mp-parcelas').textContent = 'Parcelas: ' + M(p['Parcela 15/12']) + ' até 15/12 e ' + M(p['Parcela 15/01']) + ' até 15/01.';

    var ulPag = $('#mp-pagamentos');
    ulPag.innerHTML = '';
    (dados.pagamentos || []).forEach(function (g) {
      ulPag.appendChild(el('li', {}, [
        el('span', { class: 'lr-qtd', text: '✓' }),
        el('span', { class: 'lr-desc', text: 'Pagamento recebido · ' + Tabelas.dataBR(g['Data']).slice(0, 10) }),
        el('b', { class: 'lr-valor', text: M(g['Valor']) })
      ]));
    });

    var pix = String(dados.pix || '').trim();
    $('#mp-pix').hidden = !pix;
    $('#mp-sem-pix').hidden = !!pix;
    $('#mp-pix-chave').textContent = pix;
    preencherDadosPix($('#mp-pix-dados'), dados.pixBanco, dados.pixNome);
    var w = linkWhats('Olá! Sobre o meu pedido ' + acesso.id + ' de uniformes do FutFamília (' + p['Responsável'] + '): ');
    $('#mp-whats').hidden = !w;
    if (w) $('#mp-whats').href = w;

    var ul = $('#mp-itens');
    ul.innerHTML = '';
    dados.itens.forEach(function (it) {
      var pessoa = Tabelas.itemParaPessoa(it), d = descricao(pessoa);
      ul.appendChild(el('li', {}, [
        el('div', {}, [el('strong', { text: d ? d.titulo : it['Produto'] }), el('span', { class: 'dica', text: d ? d.detalhe : '' })]),
        el('div', { class: 'item-dir' }, [el('b', { text: M(it['Valor total']) })])
      ]));
    });
    dados.patrocinios.forEach(function (s) {
      ul.appendChild(el('li', {}, [
        el('div', {}, [el('strong', { text: 'Patrocínio · ' + s['Local'] }), el('span', { class: 'dica', text: s['Marca'] || '' })]),
        el('div', { class: 'item-dir' }, [el('b', { text: M(s['Valor']) })])
      ]));
    });
    if (!ul.children.length) ul.appendChild(el('li', { class: 'vazio', text: 'Nenhum item.' }));
    var temAgasalho = dados.itens.some(function (it) { return it['Produto'] === 'Agasalho'; });
    var temNovo = dados.itens.some(function (it) { return it['Produto'] === 'Uniforme novo'; });
    $('#mp-ilustrativa').hidden = !(temAgasalho || temNovo);
    var temAntigo = dados.itens.some(function (it) { return it['Produto'] === 'Uniforme antigo'; });
    $('#mp-escudo').hidden = !temAntigo;
    avisoMinimo($('#mp-minimo'), temAgasalho, dados.agasalhosTotal,
      typeof AGASALHO_MINIMO !== 'undefined' ? AGASALHO_MINIMO : 6, 'O agasalho', 'agasalhos');
    avisoMinimo($('#mp-minimo-antigo'), temAntigo, dados.antigosTotal,
      typeof ANTIGO_MINIMO !== 'undefined' ? ANTIGO_MINIMO : 10, 'O uniforme antigo', 'camisetas do uniforme antigo');
    $('#mp-obs').hidden = !p['Observações'];
    $('#mp-obs').textContent = 'Observações: ' + (p['Observações'] || '');

    var leitura = dados.acesso === 'leitura';
    $('#btn-editar').hidden = !dados.edicaoLiberada;
    $('#mp-bloqueado').hidden = leitura || !!dados.edicaoLiberada;
    $('#confirmar').hidden = !leitura;
    $('#conf-erro').hidden = true;
    $('#ver').hidden = false;
    $('#editar').hidden = true;
  }

  // ---------- editar ----------
  function patrociniosAtuais() {
    return dados.patrocinios.map(function (s) { return { id: String(s['ID']) }; });
  }

  function pedidoEditado() {
    return {
      responsavel: $('#ed-resp').value.trim(),
      telefone: $('#ed-tel').value.trim(),
      observacoes: $('#ed-obs').value.trim(),
      pessoas: Array.prototype.map.call(document.querySelectorAll('#ed-itens .ed-item'), function (b) { return b.lerPessoa(); }),
      patrocinios: patrociniosAtuais(),
      marca: dados.patrocinios.length ? String(dados.patrocinios[0]['Marca'] || '') : ''
    };
  }

  function atualizarTotal() {
    $('#ed-total').textContent = C.moeda(C.calcularPedido(pedidoEditado()).total);
  }

  function abrirEdicao() {
    var p = dados.pedido;
    $('#ed-resp').value = p['Responsável'] || '';
    $('#ed-tel').value = p['Telefone'] || '';
    $('#ed-obs').value = p['Observações'] || '';
    var box = $('#ed-itens');
    box.innerHTML = '';
    dados.itens.forEach(function (it) { box.appendChild(EditorItens.linha(Tabelas.itemParaPessoa(it), atualizarTotal)); });
    var patro = $('#ed-patro');
    patro.hidden = !dados.patrocinios.length;
    patro.textContent = 'Patrocínio (' + dados.patrocinios.map(function (s) { return s['Local']; }).join(', ') +
      ') continua no pedido. Para mudar, fale no WhatsApp.';
    $('#ed-erros').hidden = true;
    atualizarTotal();
    $('#ver').hidden = true;
    $('#editar').hidden = false;
    $('#editar').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function mostrarErros(lista) {
    var box = $('#ed-erros');
    box.innerHTML = '';
    box.appendChild(el('ul', {}, lista.map(function (m) { return el('li', { text: m }); })));
    box.hidden = false;
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function salvar() {
    var ped = pedidoEditado();
    var erros = C.validarPedido(ped).map(function (m) { return m.replace(/^Pessoa (\d+):/, 'Item $1:'); });
    if (!ped.pessoas.length && !ped.patrocinios.length) erros = ['O pedido precisa ter pelo menos um item.'];
    if (erros.length) return mostrarErros(erros);
    var btn = $('#ed-salvar');
    btn.disabled = true;
    btn.textContent = 'Salvando…';
    api({ acao: 'editarMeuPedido', id: acesso.id, telefone: acesso.telefone, pedido: ped }).then(function (d) {
      if (d.ok) return entrar(acesso.id, ped.telefone);
      if (d.erro === 'edicao_bloqueada') { dados.edicaoLiberada = false; mostrar(); return; }
      if (d.erro === 'validacao') return mostrarErros(d.mensagens);
      if (d.erro === 'nao_encontrado') return mostrarErros(['Não foi possível confirmar seu acesso. Saia e entre de novo.']);
      if (d.erro === 'acao_desconhecida') return mostrarErros(['O sistema está sendo atualizado. Tente mais tarde.']);
      mostrarErros(['Não foi possível salvar agora. Tente de novo.']);
    }).catch(function () { mostrarErros(['Sem conexão. Tente de novo.']); })
      .then(function () { btn.disabled = false; btn.textContent = 'Salvar alterações'; });
  }

  // ---------- início ----------
  mascaraTel($('#in-tel'));
  mascaraTel($('#ed-tel'));
  mascaraTel($('#conf-tel'));
  $('#confirmar').addEventListener('submit', function (e) {
    e.preventDefault();
    var tel = $('#conf-tel').value.trim(), ce = $('#conf-erro');
    if (tel.replace(/\D/g, '').length < 10) { ce.textContent = 'Informe o telefone com DDD.'; ce.hidden = false; return; }
    var btn = $('#btn-confirmar');
    btn.disabled = true;
    api({ acao: 'consultarPedido', id: acesso.id, telefone: tel }).then(function (d) {
      if (!d.ok) { ce.textContent = 'Esse telefone não confere com o pedido.'; ce.hidden = false; return; }
      acesso = { id: acesso.id, telefone: tel };
      guardar(acesso);
      dados = d;
      mostrar();
    }).catch(function () { ce.textContent = 'Sem conexão. Tente de novo.'; ce.hidden = false; })
      .then(function () { btn.disabled = false; });
  });
  $('#in-id').addEventListener('input', function (e) { e.target.value = e.target.value.toUpperCase(); });
  $('#form-entrar').addEventListener('submit', function (e) {
    e.preventDefault();
    entrar($('#in-id').value.trim(), $('#in-tel').value.trim());
  });
  $('#btn-editar').addEventListener('click', abrirEdicao);
  $('#ed-cancelar').addEventListener('click', mostrar);
  $('#ed-salvar').addEventListener('click', salvar);
  $('#ed-add').addEventListener('click', function () {
    var b = EditorItens.linha({ modelo: 'Masculino', qtd: 1, novo: { opcao: 'kit' } }, atualizarTotal);
    $('#ed-itens').appendChild(b);
    b.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  $('#mp-copiar').addEventListener('click', function () {
    var chave = $('#mp-pix-chave').textContent, b = $('#mp-copiar');
    function ok() { b.textContent = 'Copiado ✓'; setTimeout(function () { b.textContent = 'Copiar'; }, 2000); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(chave).then(ok, function () { prompt('Copie a chave PIX:', chave); });
    else prompt('Copie a chave PIX:', chave);
  });
  $('#sair').addEventListener('click', function () {
    esquecer();
    acesso = dados = null;
    $('#area').hidden = true;
    $('#escolher').hidden = true;
    $('#entrar').hidden = false;
    $('#in-id').value = '';
    $('#in-tel').value = '';
  });

  var q = new URLSearchParams(location.search);
  var salvo = lembrado();
  if (q.get('id') || q.get('tel')) {
    $('#in-id').value = (q.get('id') || '').toUpperCase();
    $('#in-tel').value = q.get('tel') || '';
    entrar(q.get('id'), q.get('tel'));
    history.replaceState(null, '', location.pathname);
  } else if (salvo && (salvo.id || salvo.telefone)) {
    $('#in-id').value = salvo.id;
    $('#in-tel').value = salvo.telefone;
    entrar(salvo.id, salvo.telefone);
  }
})();
