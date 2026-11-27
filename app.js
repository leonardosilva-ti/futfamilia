(function () {
  var C = Catalogo;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var seq = 0;
  var reservados = [];
  var selecionados = [];

  var PRODUTOS_UI = [
    { chave: 'novo', titulo: 'Uniforme novo', opcoes: [['kit', 'Kit completo'], ['camiseta', 'Só camiseta']] },
    { chave: 'antigo', titulo: 'Uniforme antigo', opcoes: [['kit', 'Kit (camiseta, calção e meião)'], ['camiseta', 'Só camiseta']] },
    { chave: 'agasalho', titulo: 'Agasalho', opcoes: [['kit', 'Kit (jaqueta e calça)'], ['blusa', 'Só blusa'], ['calca', 'Só calça']], soMasc: true }
  ];

  function el(tag, attrs, filhos) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'class') e.className = attrs[k];
      else e.setAttribute(k, attrs[k]);
    });
    (filhos || []).forEach(function (f) { if (f) e.appendChild(f); });
    return e;
  }

  // ---------- imagens dos kits (jpg, png ou webp; esconde se não houver) ----------
  $$('img[data-src]').forEach(function (img) {
    var exts = ['jpg', 'png', 'webp', 'jpeg'], i = 0;
    img.onerror = function () {
      i++;
      if (i < exts.length) img.src = img.dataset.src + '.' + exts[i];
      else img.closest('figure').classList.add('sem-foto');
    };
    img.src = img.dataset.src + '.' + exts[0];
  });

  // ---------- telefone ----------
  $('#telefone').addEventListener('input', function (e) {
    var d = e.target.value.replace(/\D/g, '').slice(0, 11);
    var s = d;
    if (d.length > 2) s = '(' + d.slice(0, 2) + ') ' + d.slice(2);
    if (d.length > 7) s = '(' + d.slice(0, 2) + ') ' + d.slice(2, d.length - 4) + '-' + d.slice(-4);
    e.target.value = s;
  });

  // ---------- pessoas ----------
  function opcoesTamanho(select, tabela, comAdicional) {
    var atual = select.value;
    select.innerHTML = '';
    select.appendChild(el('option', { value: '', text: 'Escolha' }));
    tabela.linhas.forEach(function (l) {
      var extra = comAdicional && C.ADICIONAL_TAMANHO[l.t] ? ' (+R$ ' + C.ADICIONAL_TAMANHO[l.t] + ')' : '';
      select.appendChild(el('option', { value: l.t, text: l.t + extra }));
    });
    if (C.nomesTamanhos(tabela).indexOf(atual) >= 0) select.value = atual;
  }

  function tabelaMedidas(titulo, t, obs) {
    var thead = el('tr', {}, [el('th', { text: 'Tamanho' })].concat(t.colunas.map(function (c) { return el('th', { text: c }); })));
    var linhas = t.linhas.map(function (l) {
      return el('tr', {}, [el('td', { text: l.t })].concat(l.m.map(function (v) { return el('td', { text: String(v) }); })));
    });
    return el('div', { class: 'tab-medida' }, [
      el('h4', { text: titulo }),
      t.colunas.length ? el('table', {}, [el('thead', {}, [thead]), el('tbody', {}, linhas)]) : null,
      obs ? el('p', { class: 'dica', text: obs }) : null
    ]);
  }

  function atualizarMedidas(card, modelo) {
    var corpo = $('.medidas-corpo', card);
    corpo.innerHTML = '';
    corpo.appendChild(tabelaMedidas('Camiseta ' + modelo.toLowerCase(), C.TAMANHOS.camiseta[modelo],
      C.OBS.uniforme + (modelo === 'Masculino' ? ' ' + C.OBS.adicional : '')));
    corpo.appendChild(tabelaMedidas(modelo === 'Feminino' ? 'Shorts feminino (Dri Fit)' : 'Calção ' + modelo.toLowerCase(),
      C.TAMANHOS.calcao[modelo],
      modelo === 'Feminino' ? C.OBS.calcaoFeminino : modelo === 'Infantil' ? C.OBS.calcaoInfantil : C.OBS.uniforme));
    if (modelo === 'Masculino') {
      corpo.appendChild(tabelaMedidas('Agasalho: jaqueta', C.TAMANHOS.jaqueta, C.OBS.agasalho));
      corpo.appendChild(tabelaMedidas('Agasalho: calça', C.TAMANHOS.calca, C.OBS.agasalho));
    }
  }

  function aplicarModelo(card) {
    var modelo = modeloDe(card);
    $$('.produto', card).forEach(function (bloco) {
      var chave = bloco.dataset.chave;
      if (chave === 'agasalho') {
        var mostrar = modelo === 'Masculino';
        bloco.hidden = !mostrar;
        if (!mostrar) $('input[value=""]', bloco).checked = true;
        opcoesTamanho($('.t-jaqueta', bloco), C.TAMANHOS.jaqueta, false);
        opcoesTamanho($('.t-calca', bloco), C.TAMANHOS.calca, false);
      } else {
        opcoesTamanho($('.t-camiseta', bloco), C.TAMANHOS.camiseta[modelo], modelo === 'Masculino');
        opcoesTamanho($('.t-calcao', bloco), C.TAMANHOS.calcao[modelo], false);
      }
      aplicarOpcao(bloco);
    });
    atualizarMedidas(card, modelo);
  }

  function aplicarOpcao(bloco) {
    var op = opcaoDe(bloco);
    bloco.classList.toggle('ativo', !!op);
    if (bloco.dataset.chave === 'agasalho') {
      $('.w-jaqueta', bloco).hidden = !(op === 'kit' || op === 'blusa');
      $('.w-calca', bloco).hidden = !(op === 'kit' || op === 'calca');
    } else {
      $('.w-camiseta', bloco).hidden = !op;
      $('.w-calcao', bloco).hidden = op !== 'kit';
    }
  }

  function seletor(classe, rotulo) {
    return el('label', { class: 'w-' + classe }, [document.createTextNode(rotulo), el('select', { class: 't-' + classe })]);
  }

  function blocoProduto(id, p) {
    var nome = id + '-' + p.chave;
    var radios = [['', 'Não quero']].concat(p.opcoes).map(function (o) {
      var preco = o[0] ? ' · R$ ' + C.PRODUTOS[p.chave].opcoes[o[0]] : '';
      var input = el('input', { type: 'radio', name: nome, value: o[0] });
      if (!o[0]) input.checked = true;
      return el('label', { class: 'chip' }, [input, el('span', { text: o[1] + preco })]);
    });
    var tamanhos = p.chave === 'agasalho'
      ? [seletor('jaqueta', 'Tamanho da jaqueta'), seletor('calca', 'Tamanho da calça')]
      : [seletor('camiseta', 'Tamanho da camiseta'), seletor('calcao', 'Tamanho do calção')];
    var bloco = el('fieldset', { class: 'produto', 'data-chave': p.chave }, [
      el('legend', { text: p.titulo + (p.soMasc ? ' (só masculino)' : '') }),
      el('div', { class: 'chips' }, radios),
      el('div', { class: 'grade-2 tamanhos' }, tamanhos)
    ]);
    return bloco;
  }

  function adicionarPessoa() {
    var id = 'p' + (++seq);
    var card = $('#tpl-pessoa').content.firstElementChild.cloneNode(true);
    card.dataset.id = id;
    var seg = $('.modelo', card);
    C.MODELOS.forEach(function (m, i) {
      var input = el('input', { type: 'radio', name: id + '-modelo', value: m });
      if (i === 0) input.checked = true;
      seg.appendChild(el('label', { class: 'chip' }, [input, el('span', { text: m })]));
    });
    var prods = $('.produtos', card);
    PRODUTOS_UI.forEach(function (p) { prods.appendChild(blocoProduto(id, p)); });

    card.addEventListener('change', function (e) {
      if (e.target.name === id + '-modelo') aplicarModelo(card);
      var bloco = e.target.closest('.produto');
      if (bloco && e.target.type === 'radio') aplicarOpcao(bloco);
      atualizarResumo();
    });
    card.addEventListener('input', atualizarResumo);
    $('.f-nome', card).addEventListener('input', function (e) {
      var pos = e.target.selectionStart;
      e.target.value = e.target.value.toUpperCase();
      e.target.setSelectionRange(pos, pos);
    });
    $('.f-numero', card).addEventListener('input', function (e) { e.target.value = e.target.value.replace(/\D/g, ''); });
    $('.remover', card).addEventListener('click', function () {
      card.remove();
      renumerar();
      atualizarResumo();
    });

    $('#pessoas').appendChild(card);
    aplicarModelo(card);
    renumerar();
    atualizarResumo();
    return card;
  }

  function renumerar() {
    var cards = $$('.pessoa');
    cards.forEach(function (c, i) {
      $('.idx', c).textContent = i + 1;
      $('.remover', c).hidden = false;
    });
  }

  function modeloDe(card) { var r = $('.modelo input:checked', card); return r ? r.value : 'Masculino'; }
  function opcaoDe(bloco) { var r = $('input[type=radio]:checked', bloco); return r ? r.value : ''; }

  function lerPessoa(card) {
    var p = {
      nome: $('.f-nome', card).value.trim(),
      numero: $('.f-numero', card).value.trim(),
      qtd: parseInt($('.f-qtd', card).value, 10) || 0,
      modelo: modeloDe(card),
      novo: null, antigo: null, agasalho: null
    };
    $$('.produto', card).forEach(function (b) {
      var op = opcaoDe(b);
      if (!op || b.hidden) return;
      if (b.dataset.chave === 'agasalho') p.agasalho = { opcao: op, tamJaqueta: $('.t-jaqueta', b).value, tamCalca: $('.t-calca', b).value };
      else p[b.dataset.chave] = { opcao: op, tamanho: $('.t-camiseta', b).value, tamCalcao: $('.t-calcao', b).value };
    });
    return p;
  }

  function lerPedido() {
    return {
      acao: 'pedido',
      responsavel: $('#responsavel').value.trim(),
      telefone: $('#telefone').value.trim(),
      observacoes: $('#observacoes').value.trim(),
      pessoas: $$('.pessoa').map(lerPessoa).filter(function (p) { return !C.pessoaVazia(p); }),
      patrocinios: selecionados.map(function (id) { return { id: id }; }),
      marca: $('#marca').value.trim()
    };
  }

  function linhaTexto(l) {
    var desc = [l.nome || 'Sem nome', l.produto, l.opcao];
    if (l.tamanho && l.tamanho !== '-') desc.push(l.tamanho);
    return (l.qtd > 1 ? l.qtd + '× ' : '') + desc.join(' · ') + ': ' + C.moeda(l.total);
  }

  function preencherLinhas(ul, calc) {
    ul.innerHTML = '';
    calc.linhas.forEach(function (l) { ul.appendChild(el('li', { text: linhaTexto(l) })); });
    calc.patrocinios.forEach(function (p) { ul.appendChild(el('li', { text: 'Patrocínio · ' + p.local + ': ' + C.moeda(p.valor) })); });
    if (!ul.children.length) ul.appendChild(el('li', { class: 'dica', text: 'Nenhum item escolhido ainda.' }));
  }

  function atualizarResumo() {
    var calc = C.calcularPedido(lerPedido());
    $('#total').textContent = C.moeda(calc.total);
    $('#p1').textContent = C.moeda(calc.parcela1);
    $('#p2').textContent = C.moeda(calc.parcela2);
    preencherLinhas($('#linhas'), calc);
  }

  // ---------- patrocínio ----------
  function desenharPatrocinios() {
    var mapa = $('#mapa'), lista = $('#lista-patro');
    $$('.spot', mapa).forEach(function (b) { b.remove(); });
    lista.innerHTML = '';
    C.PATROCINIOS.forEach(function (p) {
      var res = reservados.indexOf(p.id) >= 0, sel = selecionados.indexOf(p.id) >= 0;
      var estado = res ? 'res' : sel ? 'sel' : 'livre';
      var rotulo = p.local + ', ' + C.moeda(p.valor) + (res ? ', reservado' : sel ? ', selecionado' : ', livre');
      var spot = el('button', { type: 'button', class: 'spot ' + estado, 'aria-label': rotulo, title: rotulo },
        [el('span', { text: res ? 'Reservado' : sel ? '✓' : '' })]);
      spot.style.left = (p.x - p.w / 2) + '%';
      spot.style.top = (p.y - p.h / 2) + '%';
      spot.style.width = p.w + '%';
      spot.style.height = p.h + '%';
      var item = el('button', { type: 'button', class: 'item-patro ' + estado, 'aria-pressed': String(sel) }, [
        el('span', { text: p.local }), el('b', { text: res ? 'Reservado' : C.moeda(p.valor) })
      ]);
      [spot, item].forEach(function (b) {
        if (res) b.disabled = true;
        b.addEventListener('click', function () { alternar(p.id); });
      });
      mapa.appendChild(spot);
      lista.appendChild(item);
    });
    $('#campo-marca').hidden = !selecionados.length;
  }

  function alternar(id) {
    if (reservados.indexOf(id) >= 0) return;
    var i = selecionados.indexOf(id);
    if (i >= 0) selecionados.splice(i, 1); else selecionados.push(id);
    desenharPatrocinios();
    atualizarResumo();
  }

  function carregarReservados() {
    if (!API_URL) return Promise.resolve();
    return fetch(API_URL + '?acao=patrocinios')
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.ok) {
          reservados = d.reservados || [];
          selecionados = selecionados.filter(function (id) { return reservados.indexOf(id) < 0; });
          desenharPatrocinios();
          atualizarResumo();
        }
      })
      .catch(function () { /* mantém o mapa todo livre; o servidor confere no envio */ });
  }

  // ---------- envio ----------
  function mostrarErros(lista) {
    var box = $('#erros');
    box.innerHTML = '';
    if (!lista.length) { box.hidden = true; return; }
    box.appendChild(el('p', { text: 'Confira antes de enviar:' }));
    box.appendChild(el('ul', {}, lista.map(function (m) { return el('li', { text: m }); })));
    box.hidden = false;
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function enviar() {
    var pedido = lerPedido();
    var erros = C.validarPedido(pedido);
    if (!API_URL) erros.push('O site ainda não está ligado à planilha (config.js). Avise a organização.');
    mostrarErros(erros);
    if (erros.length) return;

    var btn = $('#enviar');
    btn.disabled = true;
    btn.textContent = 'Enviando…';
    fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(pedido) })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d.ok) return sucesso(d, pedido);
        if (d.erro === 'patrocinio_indisponivel') {
          reservados = reservados.concat(d.ids);
          selecionados = selecionados.filter(function (id) { return d.ids.indexOf(id) < 0; });
          desenharPatrocinios();
          atualizarResumo();
          var nomes = d.ids.map(function (id) { return C.patrocinioPorId(id).local; }).join(', ');
          mostrarErros(['Alguém acabou de reservar: ' + nomes + '. Escolha outro espaço ou envie sem ele.']);
        } else if (d.erro === 'validacao') {
          mostrarErros(d.mensagens);
        } else {
          mostrarErros(['Não foi possível salvar o pedido agora. Tente novamente em instantes.']);
        }
      })
      .catch(function () {
        mostrarErros(['Não foi possível enviar. Verifique sua internet e tente novamente. Seus dados continuam aqui.']);
      })
      .then(function () {
        btn.disabled = false;
        btn.textContent = 'Enviar pedido';
      });
  }

  function sucesso(d, pedido) {
    $('#ok-id').textContent = d.id;
    $('#ok-total').textContent = C.moeda(d.total);
    $('#ok-p1').textContent = C.moeda(d.parcela1);
    $('#ok-p2').textContent = C.moeda(d.parcela2);
    preencherLinhas($('#ok-linhas'), C.calcularPedido(pedido));
    $('#formulario').hidden = true;
    $('#resumo').hidden = true;
    $('#sucesso').hidden = false;
    window.scrollTo(0, 0);
  }

  // ---------- início ----------
  $('#add-pessoa').addEventListener('click', function () {
    var card = adicionarPessoa();
    $('.f-nome', card).focus();
  });
  $('#enviar').addEventListener('click', enviar);
  $('#marca').addEventListener('input', atualizarResumo);
  if (!API_URL) $('#aviso-api').hidden = false;
  adicionarPessoa();
  desenharPatrocinios();
  carregarReservados();
})();
