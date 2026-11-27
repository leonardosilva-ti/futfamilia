(function () {
  var C = Catalogo;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var seq = 0;
  var reservados = [];
  var selecionados = [];

  var GRUPOS = [
    { chave: 'novo', titulo: 'Uniforme novo', opcoes: [['kit', 'Kit completo'], ['camiseta', 'Só camiseta']] },
    { chave: 'antigo', titulo: 'Uniforme antigo', opcoes: [['kit', 'Kit + meião'], ['camiseta', 'Só camiseta']] },
    { chave: 'agasalho', titulo: 'Agasalho', opcoes: [['kit', 'Jaqueta + calça'], ['blusa', 'Só jaqueta'], ['calca', 'Só calça']] }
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

  // ---------- fotos dos kits (jpg, png ou webp; some se não houver) ----------
  $$('img[data-src]').forEach(function (img) {
    var exts = ['jpg', 'png', 'webp', 'jpeg'], i = 0;
    img.onerror = function () {
      i++;
      if (i < exts.length) img.src = img.dataset.src + '.' + exts[i];
      else {
        img.closest('figure').remove();
        var v = $('.vitrine');
        if (v && !v.children.length) v.remove();
      }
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

  // ---------- tamanhos e medidas ----------
  function preencherSelect(select, tabela, comAdicional) {
    var atual = select.value;
    select.innerHTML = '';
    select.appendChild(el('option', { value: '', text: 'Escolha' }));
    tabela.linhas.forEach(function (l) {
      var extra = comAdicional && C.ADICIONAL_TAMANHO[l.t] ? '  (+R$ ' + C.ADICIONAL_TAMANHO[l.t] + ')' : '';
      select.appendChild(el('option', { value: l.t, text: l.t + extra }));
    });
    if (C.nomesTamanhos(tabela).indexOf(atual) >= 0) select.value = atual;
  }

  function tabelaMedidas(titulo, t, obs) {
    var cab = el('tr', {}, [el('th', { text: 'Tam.' })].concat(t.colunas.map(function (c) { return el('th', { text: c }); })));
    var linhas = t.linhas.map(function (l) {
      return el('tr', {}, [el('td', { text: l.t })].concat(l.m.map(function (v) { return el('td', { text: String(v) }); })));
    });
    return el('div', { class: 'tab-medida' }, [
      el('h4', { text: titulo }),
      t.colunas.length ? el('table', {}, [el('thead', {}, [cab]), el('tbody', {}, linhas)]) : null,
      obs ? el('p', { text: obs }) : null
    ]);
  }

  function atualizarMedidas(card, modelo) {
    var corpo = $('.medidas-corpo', card);
    corpo.innerHTML = '';
    corpo.appendChild(tabelaMedidas('Camiseta', C.TAMANHOS.camiseta[modelo],
      C.OBS.uniforme + (modelo === 'Masculino' ? ' ' + C.OBS.adicional : '')));
    corpo.appendChild(tabelaMedidas(modelo === 'Feminino' ? 'Shorts (Dri Fit)' : 'Calção', C.TAMANHOS.calcao[modelo],
      modelo === 'Feminino' ? C.OBS.calcaoFeminino : modelo === 'Infantil' ? C.OBS.calcaoInfantil : C.OBS.uniforme));
    if (modelo === 'Masculino') {
      corpo.appendChild(tabelaMedidas('Agasalho: jaqueta', C.TAMANHOS.jaqueta, C.OBS.agasalho));
      corpo.appendChild(tabelaMedidas('Agasalho: calça', C.TAMANHOS.calca, C.OBS.agasalho));
    }
  }

  // ---------- cartão de pessoa ----------
  function seletor(classe, rotulo) {
    return el('label', { class: 'campo w-' + classe }, [document.createTextNode(rotulo), el('select', { class: 't-' + classe })]);
  }

  function grupoProduto(g) {
    var tiles = g.opcoes.map(function (o) {
      return el('label', { class: 'tile' }, [
        el('input', { type: 'checkbox', value: o[0] }),
        el('span', { class: 'tile-nome', text: o[1] }),
        el('span', { class: 'tile-preco', text: C.moeda(C.PRODUTOS[g.chave].opcoes[o[0]]).replace(',00', '') })
      ]);
    });
    var tamanhos = g.chave === 'agasalho'
      ? [seletor('jaqueta', 'Tamanho da jaqueta'), seletor('calca', 'Tamanho da calça')]
      : [seletor('camiseta', 'Tamanho da camiseta'), seletor('calcao', 'Tamanho do calção')];
    return el('div', { class: 'grupo', 'data-chave': g.chave }, [
      el('p', { class: 'grupo-titulo', text: g.titulo }),
      el('div', { class: 'tiles' }, tiles),
      el('div', { class: 'tamanhos' }, tamanhos)
    ]);
  }

  function opcaoDe(grupo) { var c = $('input:checked', grupo); return c ? c.value : ''; }
  function modeloDe(card) { var r = $('.modelo input:checked', card); return r ? r.value : 'Masculino'; }

  function aplicarOpcao(grupo) {
    var op = opcaoDe(grupo);
    grupo.classList.toggle('ativo', !!op);
    if (grupo.dataset.chave === 'agasalho') {
      $('.w-jaqueta', grupo).hidden = !(op === 'kit' || op === 'blusa');
      $('.w-calca', grupo).hidden = !(op === 'kit' || op === 'calca');
    } else {
      $('.w-camiseta', grupo).hidden = !op;
      $('.w-calcao', grupo).hidden = op !== 'kit';
    }
    $('.tamanhos', grupo).hidden = !op;
  }

  function aplicarModelo(card) {
    var modelo = modeloDe(card);
    $$('.grupo', card).forEach(function (g) {
      if (g.dataset.chave === 'agasalho') {
        var mostrar = modelo === 'Masculino';
        g.hidden = !mostrar;
        if (!mostrar) $$('input', g).forEach(function (i) { i.checked = false; });
        preencherSelect($('.t-jaqueta', g), C.TAMANHOS.jaqueta, false);
        preencherSelect($('.t-calca', g), C.TAMANHOS.calca, false);
      } else {
        preencherSelect($('.t-camiseta', g), C.TAMANHOS.camiseta[modelo], modelo === 'Masculino');
        preencherSelect($('.t-calcao', g), C.TAMANHOS.calcao[modelo], false);
      }
      aplicarOpcao(g);
    });
    atualizarMedidas(card, modelo);
  }

  function adicionarPessoa() {
    var id = 'p' + (++seq);
    var card = $('#tpl-pessoa').content.firstElementChild.cloneNode(true);
    var seg = $('.modelo', card);
    C.MODELOS.forEach(function (m, i) {
      var input = el('input', { type: 'radio', name: id + '-modelo', value: m });
      if (i === 0) input.checked = true;
      seg.appendChild(el('label', {}, [input, el('span', { text: m })]));
    });
    GRUPOS.forEach(function (g) { $('.produtos', card).appendChild(grupoProduto(g)); });

    card.addEventListener('change', function (e) {
      var t = e.target;
      if (t.name === id + '-modelo') aplicarModelo(card);
      if (t.type === 'checkbox') {
        var grupo = t.closest('.grupo');
        if (t.checked) $$('input', grupo).forEach(function (o) { if (o !== t) o.checked = false; });
        aplicarOpcao(grupo);
      }
      atualizarResumo();
    });
    card.addEventListener('input', atualizarResumo);
    $('.f-nome', card).addEventListener('input', function (e) {
      var pos = e.target.selectionStart;
      e.target.value = e.target.value.toUpperCase();
      e.target.setSelectionRange(pos, pos);
    });
    $('.f-numero', card).addEventListener('input', function (e) { e.target.value = e.target.value.replace(/\D/g, ''); });
    var qtd = $('.f-qtd', card);
    function mudarQtd(d) {
      qtd.value = Math.min(20, Math.max(1, (parseInt(qtd.value, 10) || 1) + d));
      atualizarResumo();
    }
    $('.menos', card).addEventListener('click', function () { mudarQtd(-1); });
    $('.mais', card).addEventListener('click', function () { mudarQtd(1); });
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
      $('.remover', c).hidden = cards.length === 1;
    });
  }

  function lerPessoa(card) {
    var p = {
      nome: $('.f-nome', card).value.trim(),
      numero: $('.f-numero', card).value.trim(),
      qtd: parseInt($('.f-qtd', card).value, 10) || 0,
      modelo: modeloDe(card),
      novo: null, antigo: null, agasalho: null
    };
    $$('.grupo', card).forEach(function (g) {
      var op = opcaoDe(g);
      if (!op || g.hidden) return;
      if (g.dataset.chave === 'agasalho') p.agasalho = { opcao: op, tamJaqueta: $('.t-jaqueta', g).value, tamCalca: $('.t-calca', g).value };
      else p[g.dataset.chave] = { opcao: op, tamanho: $('.t-camiseta', g).value, tamCalcao: $('.t-calcao', g).value };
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

  // ---------- resumo ----------
  function preencherLinhas(ul, calc) {
    ul.innerHTML = '';
    calc.linhas.forEach(function (l) {
      var desc = (l.qtd > 1 ? l.qtd + '× ' : '') + l.produto + ' · ' + l.opcao + (l.nome ? ' (' + l.nome + ')' : '');
      ul.appendChild(el('li', {}, [el('span', { text: desc }), el('b', { text: C.moeda(l.total) })]));
    });
    calc.patrocinios.forEach(function (p) {
      ul.appendChild(el('li', {}, [el('span', { text: 'Patrocínio · ' + p.local }), el('b', { text: C.moeda(p.valor) })]));
    });
    if (!ul.children.length) ul.appendChild(el('li', { class: 'vazio', text: 'Nada escolhido ainda.' }));
  }

  function atualizarResumo() {
    var calc = C.calcularPedido(lerPedido());
    $('#total').textContent = C.moeda(calc.total);
    $('#barra-total').textContent = C.moeda(calc.total);
    $('#p1').textContent = C.moeda(calc.parcela1);
    $('#p2').textContent = C.moeda(calc.parcela2);
    preencherLinhas($('#linhas'), calc);
  }

  // ---------- patrocínio ----------
  function desenharPatrocinios() {
    var mapa = $('#mapa');
    $$('.spot', mapa).forEach(function (b) { b.remove(); });
    C.PATROCINIOS.forEach(function (p) {
      var res = reservados.indexOf(p.id) >= 0, sel = selecionados.indexOf(p.id) >= 0;
      var rotulo = p.local + ', ' + C.moeda(p.valor) + (res ? ', já vendido' : sel ? ', escolhido' : ', livre');
      var spot = el('button', { type: 'button', class: 'spot ' + (res ? 'res' : sel ? 'sel' : 'livre'), 'aria-label': rotulo, title: rotulo },
        [el('span', { text: res ? 'Vendido' : sel ? '✓' : '' })]);
      spot.style.left = (p.x - p.w / 2) + '%';
      spot.style.top = (p.y - p.h / 2) + '%';
      spot.style.width = p.w + '%';
      spot.style.height = p.h + '%';
      if (res) spot.disabled = true;
      spot.addEventListener('click', function () { alternar(p.id); });
      mapa.appendChild(spot);
    });
    var nomes = selecionados.map(function (id) { var p = C.patrocinioPorId(id); return p.local + ' (' + C.moeda(p.valor) + ')'; });
    $('#patro-escolhidos').textContent = nomes.length ? 'Escolhido: ' + nomes.join(', ') + '. Toque de novo para desfazer.' : 'Toque num espaço livre para escolher.';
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
    if (!API_URL) return;
    fetch(API_URL + '?acao=patrocinios')
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.ok) {
          reservados = d.reservados || [];
          selecionados = selecionados.filter(function (id) { return reservados.indexOf(id) < 0; });
          desenharPatrocinios();
          atualizarResumo();
        }
      })
      .catch(function () { /* o servidor confere de novo no envio */ });
  }

  // ---------- envio ----------
  function mostrarErros(lista) {
    var box = $('#erros');
    box.innerHTML = '';
    if (!lista.length) { box.hidden = true; return; }
    box.appendChild(el('p', { text: 'Falta pouco! Confira:' }));
    box.appendChild(el('ul', {}, lista.map(function (m) { return el('li', { text: m }); })));
    box.hidden = false;
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function enviar() {
    var pedido = lerPedido();
    var erros = C.validarPedido(pedido);
    if (!API_URL) erros.push('O site ainda não está ligado à planilha. Avise a organização.');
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
          mostrarErros(['Alguém acabou de comprar: ' + nomes + '. Escolha outro espaço ou envie sem ele.']);
        } else if (d.erro === 'validacao') {
          mostrarErros(d.mensagens);
        } else {
          mostrarErros(['Não deu para salvar agora. Tente de novo em instantes.']);
        }
      })
      .catch(function () {
        mostrarErros(['Sem conexão. Verifique a internet e tente de novo. Seus dados continuam aqui.']);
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
    $('#barra').hidden = true;
    $('#sucesso').hidden = false;
    window.scrollTo(0, 0);
  }

  // ---------- barra do total: some quando o resumo está na tela ----------
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      $('#barra').classList.toggle('escondida', es[0].isIntersecting);
    }).observe($('.conta'));
  }

  // ---------- início ----------
  $('#add-pessoa').addEventListener('click', function () {
    var card = adicionarPessoa();
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('#enviar').addEventListener('click', enviar);
  if (!API_URL) $('#aviso-api').hidden = false;
  adicionarPessoa();
  desenharPatrocinios();
  carregarReservados();
})();
