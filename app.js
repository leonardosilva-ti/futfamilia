(function () {
  var C = Catalogo;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var reservados = [];
  var selecionados = [];
  var carrinho = []; // cada item é uma "pessoa" do catálogo com um único produto
  var atual = null;  // { chave, opcao } do produto aberto na janela
  // Produtos com mínimo de produção (somando os pedidos de todos). pedidos vem da planilha.
  var MINIMOS = {
    agasalho: { minimo: typeof AGASALHO_MINIMO !== 'undefined' ? AGASALHO_MINIMO : 6, pedidos: null,
      nome: 'O agasalho', unidades: 'agasalhos' },
    antigo: { minimo: typeof ANTIGO_MINIMO !== 'undefined' ? ANTIGO_MINIMO : 10, pedidos: null,
      nome: 'O uniforme antigo', unidades: 'camisetas do uniforme antigo' }
  };

  var LOJA = [
    { chave: 'novo', titulo: 'Uniforme novo', foto: 'img/kit-novo.jpg', desc: 'Camiseta, calção e meião.', avisoRotulo: 'Imagem ilustrativa: ', aviso: 'a arte final ainda será enviada pela empresa que vai confeccionar.',
      opcoes: [['kit', 'Kit completo'], ['camiseta', 'Só camiseta']] },
    { chave: 'antigo', titulo: 'Uniforme antigo', foto: 'img/kit-antigo.jpg', desc: 'Só a camiseta. Mesmas medidas do novo.', avisoRotulo: 'Escudo novo: ', aviso: 'o emblema será trocado do Sem Querer F.C. para o Fut Família F.C.', minimo: true,
      opcoes: [['camiseta', 'Só camiseta']] },
    { chave: 'agasalho', titulo: 'Agasalho', foto: 'img/agasalho.jpg', fotoExtra: { src: 'img/calca.jpg', titulo: 'Calça do agasalho' }, fotoGrande: true,desc: 'Jaqueta e calça. Só modelo masculino.', avisoRotulo: 'Imagem ilustrativa: ', aviso: 'a arte final ainda será enviada pela empresa que vai confeccionar.', minimo: true,
      opcoes: [['kit', 'Kit (jaqueta + calça)'], ['blusa', 'Só jaqueta'], ['calca', 'Só calça']] }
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

  // ---------- telefone ----------
  $('#telefone').addEventListener('input', function (e) {
    var d = e.target.value.replace(/\D/g, '').slice(0, 11);
    var s = d;
    if (d.length > 2) s = '(' + d.slice(0, 2) + ') ' + d.slice(2);
    if (d.length > 7) s = '(' + d.slice(0, 2) + ') ' + d.slice(2, d.length - 4) + '-' + d.slice(-4);
    e.target.value = s;
  });

  // ---------- loja ----------
  function fotoLoja(src, titulo) {
    return el('a', { href: src, target: '_blank', rel: 'noopener', class: 'produto-foto', 'data-zoom': titulo, title: 'Toque para ampliar' }, [
      el('img', { src: src, alt: titulo, loading: 'lazy' })
    ]);
  }

  function desenharLoja() {
    var loja = $('#loja');
    LOJA.forEach(function (prod) {
      var botoes = prod.opcoes.map(function (o) {
        var b = el('button', { type: 'button', class: 'opcao-loja' }, [
          el('span', { text: o[1] }),
          el('b', { text: C.moeda(C.PRODUTOS[prod.chave].opcoes[o[0]]) }),
          el('span', { class: 'add', text: 'Adicionar' })
        ]);
        b.addEventListener('click', function () { abrirJanela(prod, o); });
        return b;
      });
      loja.appendChild(el('article', { class: prod.fotoGrande ? 'produto-loja foto-grande' : 'produto-loja' }, [
        el('div', { class: 'produto-fotos' }, [
          fotoLoja(prod.foto, prod.titulo),
          prod.fotoExtra ? fotoLoja(prod.fotoExtra.src, prod.fotoExtra.titulo) : null
        ]),
        el('div', { class: 'produto-info' }, [
          el('h3', { text: prod.titulo }),
          el('p', { class: 'dica', text: prod.desc }),
          prod.aviso ? el('p', { class: 'aviso-ilustrativa' }, [el('b', { text: prod.avisoRotulo }), document.createTextNode(prod.aviso)]) : null,
          prod.minimo ? el('div', { class: 'aviso-minimo', id: prod.chave + '-minimo' }) : null,
          el('div', { class: 'opcoes-loja' }, botoes)
        ])
      ]));
    });
  }

  // ---------- visualizador de foto com zoom ----------
  var Zoom = (function () {
    var box = $('#zoom'), palco = $('#zoom-palco'), img = $('#zoom-img');
    var MIN = 1, MAX = 5;
    var s = 1, tx = 0, ty = 0, origem = null;
    var ponteiros = {}, pinca = null, arrasto = null, moveu = false, ultimoToque = 0;

    function aplicar() {
      // limita o deslocamento para a foto não sumir da tela
      var r = palco.getBoundingClientRect();
      var mx = Math.max(0, (img.offsetWidth * s - r.width) / 2 + 40), my = Math.max(0, (img.offsetHeight * s - r.height) / 2 + 40);
      tx = Math.max(-mx, Math.min(mx, tx));
      ty = Math.max(-my, Math.min(my, ty));
      if (s === 1) { tx = 0; ty = 0; }
      img.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + s + ')';
      $('#zoom-nivel').textContent = Math.round(s * 100) + '%';
      $('#zoom-menos').disabled = s <= MIN;
      $('#zoom-mais').disabled = s >= MAX;
      palco.classList.toggle('ampliada', s > 1);
    }

    // muda o zoom mantendo fixo o ponto (cx, cy) da tela
    function zoomPara(novo, cx, cy) {
      novo = Math.max(MIN, Math.min(MAX, novo));
      var r = palco.getBoundingClientRect();
      var px = (cx === undefined ? r.left + r.width / 2 : cx) - (r.left + r.width / 2);
      var py = (cy === undefined ? r.top + r.height / 2 : cy) - (r.top + r.height / 2);
      tx = px - (px - tx) * (novo / s);
      ty = py - (py - ty) * (novo / s);
      s = novo;
      aplicar();
    }

    function abrir(src, alt, de) {
      origem = de || null;
      img.src = src;
      img.alt = alt || '';
      s = 1; tx = 0; ty = 0;
      box.hidden = false;
      document.body.classList.add('zoom-aberto');
      aplicar();
      $('#zoom-fechar').focus();
    }

    function fechar() {
      box.hidden = true;
      document.body.classList.remove('zoom-aberto');
      ponteiros = {}; pinca = null; arrasto = null;
      if (origem) origem.focus();
    }

    function distancia() {
      var p = Object.keys(ponteiros).map(function (k) { return ponteiros[k]; });
      return { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), cx: (p[0].x + p[1].x) / 2, cy: (p[0].y + p[1].y) / 2 };
    }

    palco.addEventListener('pointerdown', function (e) {
      palco.setPointerCapture(e.pointerId);
      ponteiros[e.pointerId] = { x: e.clientX, y: e.clientY };
      moveu = false;
      var n = Object.keys(ponteiros).length;
      if (n === 2) { var m = distancia(); pinca = { d: m.d, s: s }; arrasto = null; }
      else if (n === 1) arrasto = { x: e.clientX, y: e.clientY, tx: tx, ty: ty };
    });
    palco.addEventListener('pointermove', function (e) {
      if (!ponteiros[e.pointerId]) return;
      ponteiros[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (pinca && Object.keys(ponteiros).length === 2) {
        var m = distancia();
        moveu = true;
        zoomPara(pinca.s * m.d / pinca.d, m.cx, m.cy);
      } else if (arrasto && s > 1) {
        var dx = e.clientX - arrasto.x, dy = e.clientY - arrasto.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) moveu = true;
        tx = arrasto.tx + dx; ty = arrasto.ty + dy;
        aplicar();
      }
    });
    function soltar(e) {
      var era = Object.keys(ponteiros).length;
      delete ponteiros[e.pointerId];
      if (era === 2) pinca = null;
      if (Object.keys(ponteiros).length === 1) {
        var k = Object.keys(ponteiros)[0];
        arrasto = { x: ponteiros[k].x, y: ponteiros[k].y, tx: tx, ty: ty };
      } else if (!Object.keys(ponteiros).length) {
        arrasto = null;
        if (!moveu && e.type === 'pointerup') {
          var agora = Date.now();
          if (agora - ultimoToque < 300) { zoomPara(s > 1 ? 1 : 2.5, e.clientX, e.clientY); ultimoToque = 0; }
          else {
            ultimoToque = agora;
            // toque fora da foto (no fundo) fecha
            if (e.target === palco) setTimeout(function () { if (ultimoToque === agora) fechar(); }, 300);
          }
        }
      }
    }
    palco.addEventListener('pointerup', soltar);
    palco.addEventListener('pointercancel', soltar);
    palco.addEventListener('wheel', function (e) {
      e.preventDefault();
      zoomPara(s * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY);
    }, { passive: false });
    img.addEventListener('dragstart', function (e) { e.preventDefault(); });

    $('#zoom-mais').addEventListener('click', function () { zoomPara(s * 1.5); });
    $('#zoom-menos').addEventListener('click', function () { zoomPara(s / 1.5); });
    $('#zoom-ajustar').addEventListener('click', function () { s = 1; aplicar(); });
    $('#zoom-fechar').addEventListener('click', fechar);
    document.addEventListener('keydown', function (e) {
      if (box.hidden) return;
      if (e.key === 'Escape') fechar();
      else if (e.key === '+' || e.key === '=') zoomPara(s * 1.5);
      else if (e.key === '-') zoomPara(s / 1.5);
    });
    window.addEventListener('resize', function () { if (!box.hidden) aplicar(); });

    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[data-zoom]');
      if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      abrir(a.getAttribute('href'), a.getAttribute('data-zoom'), a);
    });

    return { abrir: abrir, fechar: fechar };
  })();

  // ---------- janela do produto ----------
  var janela = $('#janela');

  function preencherSelect(select, tabela, comAdicional) {
    select.innerHTML = '';
    select.appendChild(el('option', { value: '', text: 'Escolha' }));
    tabela.linhas.forEach(function (l) {
      var extra = comAdicional && C.ADICIONAL_TAMANHO[l.t] ? ' (+' + C.moeda(C.ADICIONAL_TAMANHO[l.t]) + ')' : '';
      select.appendChild(el('option', { value: l.t, text: l.t + extra }));
    });
  }

  function tabelaMedidas(titulo, t, obs) {
    var cab = el('tr', {}, [el('th', { text: 'Tamanho' })].concat(t.colunas.map(function (c) { return el('th', { text: c }); })));
    var linhas = t.linhas.map(function (l) {
      return el('tr', {}, [el('td', { text: l.t })].concat(l.m.map(function (v) { return el('td', { text: String(v) }); })));
    });
    return el('div', { class: 'tab-medida' }, [
      el('h4', { text: titulo }),
      t.colunas.length ? el('table', {}, [el('thead', {}, [cab]), el('tbody', {}, linhas)]) : null,
      obs ? el('p', { class: 'dica', text: obs }) : null
    ]);
  }

  function modeloJanela() {
    if (atual.chave === 'agasalho') return 'Masculino';
    var r = $('#j-modelo input:checked');
    return r ? r.value : 'Masculino';
  }

  function ajustarJanela() {
    var modelo = modeloJanela(), op = atual.opcao, ag = atual.chave === 'agasalho';
    var t1 = $('#j-tam1'), t2 = $('#j-tam2'), med = $('#j-medidas');
    med.innerHTML = '';
    if (ag) {
      $('#j-rotulo-tam1').textContent = 'Tamanho da jaqueta';
      $('#j-rotulo-tam2').textContent = 'Tamanho da calça';
      preencherSelect(t1, C.TAMANHOS.jaqueta, false);
      preencherSelect(t2, C.TAMANHOS.calca, false);
      $('#j-w-tam1').hidden = op === 'calca';
      $('#j-w-tam2').hidden = op === 'blusa';
      if (op !== 'calca') med.appendChild(tabelaMedidas('Jaqueta', C.TAMANHOS.jaqueta, C.OBS.agasalho));
      if (op !== 'blusa') med.appendChild(tabelaMedidas('Calça', C.TAMANHOS.calca, C.OBS.agasalho));
    } else {
      $('#j-rotulo-tam1').textContent = 'Tamanho da camiseta';
      $('#j-rotulo-tam2').textContent = modelo === 'Feminino' ? 'Tamanho do shorts' : 'Tamanho do calção';
      preencherSelect(t1, C.TAMANHOS.camiseta[modelo], modelo === 'Masculino');
      preencherSelect(t2, C.TAMANHOS.calcao[modelo], false);
      $('#j-w-tam1').hidden = false;
      $('#j-w-tam2').hidden = op !== 'kit';
      med.appendChild(tabelaMedidas('Camiseta ' + modelo.toLowerCase(), C.TAMANHOS.camiseta[modelo],
        C.OBS.uniforme + (modelo === 'Masculino' ? ' ' + C.OBS.adicional : '')));
      if (op === 'kit') {
        med.appendChild(tabelaMedidas(modelo === 'Feminino' ? 'Shorts feminino (Dri Fit)' : 'Calção ' + modelo.toLowerCase(),
          C.TAMANHOS.calcao[modelo],
          modelo === 'Feminino' ? C.OBS.calcaoFeminino : modelo === 'Infantil' ? C.OBS.calcaoInfantil : C.OBS.uniforme));
      }
    }
    atualizarPrecoJanela();
  }

  function itemDaJanela() {
    var p = {
      nome: $('#j-nome').value.trim(),
      numero: atual.chave === 'agasalho' ? '' : $('#j-numero').value.trim(),
      qtd: parseInt($('#j-qtd').value, 10) || 0,
      modelo: modeloJanela(),
      novo: null, antigo: null, agasalho: null
    };
    var t1 = $('#j-tam1').value, t2 = $('#j-tam2').value;
    if (atual.chave === 'agasalho') {
      p.agasalho = { opcao: atual.opcao, tamJaqueta: atual.opcao === 'calca' ? '' : t1, tamCalca: atual.opcao === 'blusa' ? '' : t2 };
    } else {
      p[atual.chave] = { opcao: atual.opcao, tamanho: t1, tamCalcao: atual.opcao === 'kit' ? t2 : '' };
    }
    return p;
  }

  function atualizarPrecoJanela() {
    var linhas = C.calcularItem(itemDaJanela());
    var total = linhas.length ? linhas[0].total : 0;
    $('#j-adicionar').textContent = 'Adicionar · ' + C.moeda(total);
  }

  function abrirJanela(prod, o) {
    atual = { chave: prod.chave, opcao: o[0] };
    var ag = prod.chave === 'agasalho';
    $('#j-produto').textContent = prod.titulo;
    $('#j-opcao').textContent = o[1];
    $('#form-item').reset();
    $('#j-qtd').value = 1;
    $('#j-modelo').hidden = ag;
    $('#j-w-numero').hidden = ag;
    $('#j-rotulo-nome').textContent = ag ? 'Para quem é? (nome)' : 'Nome na camiseta';
    var primeiro = $('#j-modelo input');
    if (primeiro) primeiro.checked = true;
    $('#j-erros').hidden = true;
    ajustarJanela();
    if (janela.showModal) janela.showModal(); else janela.setAttribute('open', '');
    setTimeout(function () { (ag ? $('#j-nome') : $('#j-modelo input:checked')).focus(); }, 50);
  }

  function fecharJanela() {
    if (janela.close) janela.close(); else janela.removeAttribute('open');
  }

  function montarJanela() {
    var seg = $('#j-modelo');
    C.MODELOS.forEach(function (m) {
      seg.appendChild(el('label', { class: 'chip' }, [
        el('input', { type: 'radio', name: 'j-modelo', value: m }),
        el('span', { text: m })
      ]));
    });
    seg.addEventListener('change', ajustarJanela);
    $('#j-tam1').addEventListener('change', atualizarPrecoJanela);
    $('#j-qtd').addEventListener('input', atualizarPrecoJanela);
    $('#j-nome').addEventListener('input', function (e) {
      var pos = e.target.selectionStart;
      e.target.value = e.target.value.toUpperCase();
      e.target.setSelectionRange(pos, pos);
    });
    $('#j-numero').addEventListener('input', function (e) { e.target.value = e.target.value.replace(/\D/g, ''); });
    function mudarQtd(d) {
      var q = $('#j-qtd');
      q.value = Math.min(20, Math.max(1, (parseInt(q.value, 10) || 1) + d));
      atualizarPrecoJanela();
    }
    $('#j-menos').addEventListener('click', function () { mudarQtd(-1); });
    $('#j-mais').addEventListener('click', function () { mudarQtd(1); });
    $('#j-fechar').addEventListener('click', fecharJanela);
    $('#j-cancelar').addEventListener('click', fecharJanela);
    janela.addEventListener('click', function (e) { if (e.target === janela) fecharJanela(); });

    $('#form-item').addEventListener('submit', function (e) {
      e.preventDefault();
      var item = itemDaJanela();
      // Reaproveita a validação do pedido, só para este item.
      var erros = C.validarPedido({ responsavel: 'x', telefone: '0000000000', pessoas: [item], patrocinios: [] })
        .map(function (m) { return m.replace(/^Pessoa 1: /, ''); })
        .map(function (m) { return m.charAt(0).toUpperCase() + m.slice(1); });
      var box = $('#j-erros');
      box.innerHTML = '';
      if (erros.length) {
        box.appendChild(el('ul', {}, erros.map(function (m) { return el('li', { text: m }); })));
        box.hidden = false;
        return;
      }
      box.hidden = true;
      carrinho.push(item);
      fecharJanela();
      desenharCarrinho();
      atualizarResumo();
      avisar('Adicionado ao pedido ✓');
    });
  }

  function avisar(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(avisar.t);
    avisar.t = setTimeout(function () { t.hidden = true; }, 2200);
  }

  // ---------- carrinho ----------
  function descricaoItem(p) {
    var l = C.calcularItem(p)[0];
    var tam = [];
    if (l.tamanho && l.tamanho !== '-') tam.push((p.agasalho ? 'Jaqueta ' : 'Camiseta ') + l.tamanho);
    if (l.tamCalcao && l.tamCalcao !== '-') tam.push((p.agasalho ? 'Calça ' : p.modelo === 'Feminino' ? 'Shorts ' : 'Calção ') + l.tamCalcao);
    var quem = p.nome + (p.numero ? ' #' + p.numero : '');
    var detalhe = [p.agasalho ? null : p.modelo, quem].concat(tam).filter(Boolean).join(' · ');
    return { titulo: (l.qtd > 1 ? l.qtd + '× ' : '') + l.produto + ' · ' + l.opcao, detalhe: detalhe, total: l.total };
  }

  function desenharCarrinho() {
    var ul = $('#carrinho');
    ul.innerHTML = '';
    if (!carrinho.length) {
      ul.appendChild(el('li', { class: 'vazio', text: 'Nenhum item ainda. Escolha os produtos acima.' }));
      return;
    }
    carrinho.forEach(function (p, i) {
      var d = descricaoItem(p);
      var rem = el('button', { type: 'button', class: 'remover', 'aria-label': 'Remover ' + d.titulo, text: 'Remover' });
      rem.addEventListener('click', function () {
        carrinho.splice(i, 1);
        desenharCarrinho();
        atualizarResumo();
      });
      ul.appendChild(el('li', {}, [
        el('div', {}, [el('strong', { text: d.titulo }), el('span', { class: 'dica', text: d.detalhe })]),
        el('div', { class: 'item-dir' }, [el('b', { text: C.moeda(d.total) }), rem])
      ]));
    });
  }

  function lerPedido() {
    return {
      acao: 'pedido',
      responsavel: $('#responsavel').value.trim(),
      telefone: $('#telefone').value.trim(),
      observacoes: $('#observacoes').value.trim(),
      pessoas: carrinho.slice(),
      patrocinios: selecionados.map(function (id) { return { id: id }; }),
      marca: $('#marca').value.trim()
    };
  }

  function linhaResumo(qtd, titulo, detalhe, valor) {
    return el('li', {}, [
      el('span', { class: 'lr-qtd', text: qtd + '×' }),
      el('span', { class: 'lr-desc' }, [el('span', { text: titulo }), detalhe ? el('small', { text: detalhe }) : null]),
      el('b', { class: 'lr-valor', text: C.moeda(valor) })
    ]);
  }

  function preencherLinhas(ul, calc) {
    ul.innerHTML = '';
    ul.classList.add('linhas-resumo');
    calc.linhas.forEach(function (l) {
      var tam = [l.tamanho, l.tamCalcao].filter(function (t) { return t && t !== '-'; }).join(' / ');
      ul.appendChild(linhaResumo(l.qtd, l.produto + ' · ' + l.opcao, [l.nome, tam].filter(Boolean).join(' · '), l.total));
    });
    calc.patrocinios.forEach(function (p) { ul.appendChild(linhaResumo(1, 'Patrocínio · ' + p.local, '', p.valor)); });
    if (!ul.children.length) ul.appendChild(el('li', { class: 'vazio', text: 'Nenhum item escolhido ainda.' }));
  }

  function noCarrinho(chave) {
    return carrinho.reduce(function (s, p) { return s + (p[chave] ? (parseInt(p.qtd, 10) || 0) : 0); }, 0);
  }

  // Aviso do mínimo de produção (agasalho, uniforme antigo). Some quando o mínimo já foi
  // atingido pelos pedidos salvos; volta se o total cair abaixo (pedido removido ou editado).
  function atualizarMinimo(chave) {
    var box = $('#' + chave + '-minimo'), m = MINIMOS[chave];
    if (!box) return;
    var conhecido = typeof m.pedidos === 'number';
    box.hidden = conhecido && m.pedidos >= m.minimo;
    if (box.hidden) return;
    var meu = noCarrinho(chave);
    box.innerHTML = '';
    box.className = 'aviso-minimo';
    box.appendChild(el('p', { text: m.nome + ' só será produzido se tivermos no mínimo ' + m.minimo + ' ' + m.unidades +
      ' no total, somando os pedidos de todo mundo (você não precisa pedir ' + m.minimo + ').' }));
    if (!conhecido) return;
    var com = m.pedidos + meu, falta = Math.max(0, m.minimo - com);
    var status;
    if (falta === 0) {
      box.className = 'aviso-minimo ok';
      status = '✓ Com o seu pedido, o mínimo de ' + m.minimo + ' ' + m.unidades + ' será atingido!';
    } else {
      status = 'Já temos ' + m.pedidos + ' de ' + m.minimo + '. ' +
        (meu ? 'Contando o seu, faltam ' : 'Faltam ') + falta + ' para atingir o mínimo.';
    }
    var barra = el('div', { class: 'barra-minimo' }, [el('i')]);
    barra.firstChild.style.width = Math.min(100, Math.round(com / m.minimo * 100)) + '%';
    box.appendChild(el('strong', { text: status }));
    box.appendChild(barra);
  }

  function atualizarResumo() {
    Object.keys(MINIMOS).forEach(atualizarMinimo);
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
    if (!API_URL) return;
    fetch(API_URL + '?acao=patrocinios')
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.ok) {
          reservados = d.reservados || [];
          if (typeof d.agasalhos === 'number') MINIMOS.agasalho.pedidos = d.agasalhos;
          if (typeof d.antigos === 'number') MINIMOS.antigo.pedidos = d.antigos;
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
    box.appendChild(el('p', { text: 'Confira antes de enviar:' }));
    box.appendChild(el('ul', {}, lista.map(function (m) { return el('li', { text: m }); })));
    box.hidden = false;
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function enviar() {
    var pedido = lerPedido();
    var erros = C.validarPedido(pedido);
    if (!pedido.pessoas.length && !pedido.patrocinios.length) {
      erros = erros.filter(function (m) { return m.indexOf('pelo menos uma pessoa') < 0; });
      erros.unshift('Adicione pelo menos um produto (ou escolha um patrocínio).');
    }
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
          $('.patro').open = true;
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

  function linkWhats(texto) {
    if (typeof WHATSAPP === 'undefined' || !WHATSAPP) return '';
    return 'https://wa.me/' + WHATSAPP + (texto ? '?text=' + encodeURIComponent(texto) : '');
  }

  function copiar(texto, botao) {
    function ok() { botao.textContent = 'Copiado ✓'; setTimeout(function () { botao.textContent = 'Copiar'; }, 2000); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(texto).then(ok, function () { prompt('Copie a chave PIX:', texto); });
    } else {
      prompt('Copie a chave PIX:', texto);
    }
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

  function sucesso(d, pedido) {
    $('#ok-id').textContent = d.id;
    $('#ok-pix-p1').textContent = C.moeda(d.parcela1);
    $('#ok-pix-p2').textContent = C.moeda(d.parcela2);
    var pix = String(d.pix || '').trim();
    $('#ok-pix').hidden = !pix;
    $('#ok-sem-pix').hidden = !!pix;
    $('#ok-pix-chave').textContent = pix;
    preencherDadosPix($('#ok-pix-dados'), d.pixBanco, d.pixNome);
    $('#ok-copiar').onclick = function () { copiar(pix, $('#ok-copiar')); };
    var msg = 'Olá! Fiz o pedido ' + d.id + ' de uniformes do FutFamília em nome de ' + pedido.responsavel +
      '. Total ' + C.moeda(d.total) + ' (' + C.moeda(d.parcela1) + ' até 15/12 e ' + C.moeda(d.parcela2) + ' até 15/01).';
    $('#ok-meu').href = 'meu-pedido.html?id=' + encodeURIComponent(d.id) + '&tel=' + encodeURIComponent(pedido.telefone.replace(/\D/g, ''));
    var w = linkWhats(msg);
    $('#ok-whats').hidden = !w;
    if (w) $('#ok-whats').href = w;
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
  $('#enviar').addEventListener('click', enviar);
  $('#marca').addEventListener('input', atualizarResumo);
  if (!API_URL) $('#aviso-api').hidden = false;
  var topoWhats = linkWhats('Olá! Tenho uma dúvida sobre o pedido de uniformes do FutFamília.');
  $('#topo-whats').hidden = !topoWhats;
  if (topoWhats) $('#topo-whats').href = topoWhats;
  desenharLoja();
  montarJanela();
  desenharCarrinho();
  desenharPatrocinios();
  atualizarResumo();
  carregarReservados();
})();
