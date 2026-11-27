(function () {
  var $ = function (s) { return document.querySelector(s); };
  var dados = null;
  var senha = '';
  var abertos = {}; // pedidos expandidos, para manter abertos ao redesenhar

  function guardar(v) { try { sessionStorage.setItem('ff-senha', v); } catch (e) { /* sem storage */ } }
  function lembrada() { try { return sessionStorage.getItem('ff-senha') || ''; } catch (e) { return ''; } }

  function el(tag, attrs, filhos) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]);
    });
    (filhos || []).forEach(function (f) { if (f) e.appendChild(f); });
    return e;
  }

  function soma(lista, campo) {
    return lista.reduce(function (s, x) { return s + (Number(x[campo]) || 0); }, 0);
  }

  function erroLogin(msg) {
    var p = $('#login-erro');
    p.textContent = msg;
    p.hidden = !msg;
  }

  function carregar() {
    if (!API_URL) { erroLogin('Configure a URL da API em config.js.'); return Promise.resolve(); }
    $('#atualizado').textContent = 'Carregando…';
    return fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ acao: 'admin', senha: senha })
    })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d.ok) {
          guardar('');
          $('#painel').hidden = true;
          $('#login').hidden = false;
          erroLogin(d.erro === 'senha' ? 'Senha incorreta.' : 'Erro ao carregar: ' + (d.mensagem || d.erro));
          return;
        }
        guardar(senha);
        dados = d;
        $('#login').hidden = true;
        $('#painel').hidden = false;
        desenhar();
      })
      .catch(function () {
        erroLogin('Não foi possível conectar. Verifique a internet.');
        $('#atualizado').textContent = 'Falha ao atualizar.';
      });
  }

  function desenhar() {
    var M = Catalogo.moeda;
    var vendidos = dados.patrocinios.filter(function (p) { return String(p['ID Pedido']).trim(); });
    $('#c-pedidos').textContent = dados.pedidos.length;
    $('#c-total').textContent = M(soma(dados.pedidos, 'Total'));
    $('#c-p1').textContent = M(soma(dados.pedidos, 'Parcela 15/12'));
    $('#c-p2').textContent = M(soma(dados.pedidos, 'Parcela 15/01'));
    $('#c-patro').textContent = vendidos.length + '/' + dados.patrocinios.length;
    dados.pagamentos = dados.pagamentos || [];
    var recebido = soma(dados.pagamentos, 'Valor');
    $('#c-recebido').textContent = M(recebido);
    $('#c-falta').textContent = M(Math.max(0, soma(dados.pedidos, 'Total') - recebido));
    if (document.activeElement !== $('#pix')) $('#pix').value = (dados.config && dados.config.pix) || '';
    $('#atualizado').textContent = 'Atualizado às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    filtrar();
  }

  function parseValor(v) {
    var t = String(v || '').trim().replace(/[^\d.,]/g, '');
    if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
    var n = Number(t);
    return isFinite(n) ? Math.round(n * 100) / 100 : NaN;
  }

  function api(corpo) {
    corpo.senha = senha;
    return fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(corpo) })
      .then(function (r) { return r.json(); });
  }

  function erroApi(d) {
    if (d.erro === 'senha') return 'Senha inválida. Entre de novo.';
    if (d.erro === 'acao_desconhecida') return 'O Apps Script está desatualizado: cole o novo Code.gs e publique uma nova versão.';
    if (d.erro === 'valor_invalido') return 'Informe um valor maior que zero.';
    if (d.erro === 'pedido_inexistente') return 'Pedido não encontrado na planilha.';
    if (d.erro === 'pagamento_inexistente') return 'Esse pagamento já foi removido.';
    return 'Erro: ' + (d.mensagem || d.erro);
  }

  function blocoPagamentos(p, id, pagos, pago) {
    var M = Catalogo.moeda;
    var total = Number(p['Total']) || 0;
    var falta = Math.max(0, Math.round((total - pago) * 100) / 100);
    var pct = total > 0 ? Math.min(100, Math.round(pago / total * 100)) : 0;
    var barra = el('div', { class: 'barra-pago' }, [el('i')]);
    barra.firstChild.style.width = pct + '%';

    var lista = el('ul', { class: 'lista-pag' }, pagos.map(function (g) {
      var rem = el('button', { type: 'button', text: 'Remover' });
      rem.addEventListener('click', function () {
        if (!confirm('Remover o pagamento de ' + M(g['Valor']) + '?')) return;
        rem.disabled = true;
        api({ acao: 'removerPagamento', id: g['ID'] }).then(function (d) {
          if (!d.ok && d.erro !== 'pagamento_inexistente') { alert(erroApi(d)); rem.disabled = false; return; }
          dados.pagamentos = dados.pagamentos.filter(function (x) { return x['ID'] !== g['ID']; });
          desenhar();
        }).catch(function () { alert('Sem conexão. Tente de novo.'); rem.disabled = false; });
      });
      return el('li', {}, [
        el('span', { text: Tabelas.dataBR(g['Data']) + ' · ' + M(g['Valor']) + (g['Observação'] ? ' · ' + g['Observação'] : '') }),
        rem
      ]);
    }));
    if (!pagos.length) lista.appendChild(el('li', { class: 'dica', text: 'Nenhum pagamento registrado.' }));

    var valor = el('input', { inputmode: 'decimal', placeholder: 'Valor (R$)', 'aria-label': 'Valor pago' });
    var obs = el('input', { placeholder: 'Observação (ex.: PIX, dinheiro)', maxlength: '200', 'aria-label': 'Observação' });
    var btn = el('button', { type: 'submit', class: 'btn', text: 'Registrar' });
    var msg = el('p', { class: 'msg-pag' });
    msg.hidden = true;
    var form = el('form', { class: 'form-pag' }, [valor, obs, btn]);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = parseValor(valor.value);
      msg.hidden = false;
      if (!(v > 0)) { msg.textContent = 'Informe um valor maior que zero.'; return; }
      btn.disabled = true;
      msg.textContent = 'Salvando…';
      api({ acao: 'registrarPagamento', pedido: id, valor: v, obs: obs.value }).then(function (d) {
        btn.disabled = false;
        if (!d.ok) { msg.textContent = erroApi(d); return; }
        dados.pagamentos.push(d.pagamento);
        desenhar();
      }).catch(function () { btn.disabled = false; msg.textContent = 'Sem conexão. Tente de novo.'; });
    });

    var atalhos = el('div', { class: 'atalhos' });
    var p1 = Math.max(0, Math.round(((Number(p['Parcela 15/12']) || 0) - pago) * 100) / 100);
    if (p1 > 0) atalhos.appendChild(el('button', { type: 'button', 'data-v': p1, text: 'Completar 1ª parcela (' + M(p1) + ')' }));
    if (falta > 0) atalhos.appendChild(el('button', { type: 'button', 'data-v': falta, text: 'Quitar (' + M(falta) + ')' }));
    atalhos.addEventListener('click', function (e) {
      var v = e.target.getAttribute('data-v');
      if (v) { valor.value = String(v).replace('.', ','); valor.focus(); }
    });

    return el('div', { class: 'pagos' }, [
      el('h4', { text: 'Pago ' + M(pago) + ' de ' + M(total) + (falta > 0 ? ' · falta ' + M(falta) : ' · quitado ✓') }),
      barra, lista, falta > 0 ? form : null, falta > 0 && atalhos.children.length ? atalhos : null, msg
    ]);
  }

  function telWhats(tel) {
    var d = String(tel || '').replace(/\D/g, '');
    if (d.length === 10 || d.length === 11) d = '55' + d;
    return d.length >= 12 ? d : '';
  }

  function linhaItem(i) {
    var M = Catalogo.moeda;
    var ag = i['Produto'] === 'Agasalho';
    var quem = String(i['Nome na camiseta'] || '') + (i['Número'] && i['Número'] !== '-' ? ' #' + i['Número'] : '');
    var tam = [];
    if (i['Tamanho'] && i['Tamanho'] !== '-') tam.push((ag ? 'Jaqueta ' : 'Camiseta ') + i['Tamanho']);
    if (i['Tam. calção'] && i['Tam. calção'] !== '-') tam.push((ag ? 'Calça ' : 'Calção ') + i['Tam. calção']);
    var qtd = Number(i['Qtd']) || 1;
    return el('tr', {}, [
      el('td', {}, [
        el('strong', { text: quem || '—' }),
        el('small', { text: i['Produto'] + ' · ' + i['Opção'] + (ag ? '' : ' · ' + i['Modelo']) })
      ]),
      el('td', { class: 'tam', text: tam.join(' · ') || '—' }),
      el('td', { class: 'col-num', text: qtd + '×' }),
      el('td', { class: 'col-num', text: M(i['Valor total']) })
    ]);
  }

  function cartaoPedido(p, ctx) {
    var M = Catalogo.moeda;
    var id = String(p['ID']);
    var total = Number(p['Total']) || 0;
    var pago = ctx.pago, sit = ctx.sit;
    var falta = Math.max(0, Math.round((total - pago) * 100) / 100);
    var pct = total > 0 ? Math.min(100, Math.round(pago / total * 100)) : 0;
    var qtdItens = ctx.itens.reduce(function (s, i) { return s + (Number(i['Qtd']) || 1); }, 0);
    var resumoItens = [qtdItens ? qtdItens + (qtdItens > 1 ? ' peças' : ' peça') : '', ctx.patros.length ? ctx.patros.length + ' patrocínio' + (ctx.patros.length > 1 ? 's' : '') : '']
      .filter(Boolean).join(' · ');

    var mini = el('div', { class: 'barra-pago mini' }, [el('i')]);
    mini.firstChild.style.width = pct + '%';

    var summary = el('summary', {}, [
      el('div', { class: 'ped-topo' }, [
        el('span', { class: 'ped-id', text: id }),
        el('span', { class: 'sit sit-' + sit.split(' ')[0], text: sit }),
        el('span', { class: 'ped-data', text: Tabelas.dataBR(p['Data']) })
      ]),
      el('div', { class: 'ped-linha' }, [
        el('div', { class: 'ped-quem' }, [
          el('strong', { text: p['Responsável'] }),
          el('small', { text: p['Telefone'] + (resumoItens ? ' · ' + resumoItens : '') })
        ]),
        el('div', { class: 'ped-valor' }, [
          el('b', { text: M(total) }),
          el('small', { text: falta > 0 ? 'falta ' + M(falta) : 'quitado ✓' })
        ])
      ]),
      mini
    ]);

    var corpo = el('div', { class: 'ped-corpo' });

    var w = telWhats(p['Telefone']);
    var acoes = el('div', { class: 'ped-acoes' });
    if (w) {
      var msg = 'Olá, ' + p['Responsável'] + '! Sobre o pedido ' + id + ' de uniformes do FutFamília: total ' + M(total) +
        ', pago ' + M(pago) + (falta > 0 ? ', falta ' + M(falta) + '.' : '. Tudo quitado, obrigado!');
      acoes.appendChild(el('a', { class: 'acao whats', href: 'https://wa.me/' + w + '?text=' + encodeURIComponent(msg), target: '_blank', rel: 'noopener', text: 'WhatsApp' }));
      acoes.appendChild(el('a', { class: 'acao', href: 'tel:+' + w, text: 'Ligar' }));
    }
    var btnEditar = el('button', { type: 'button', class: 'acao editar', text: 'Editar pedido' });
    btnEditar.addEventListener('click', function () { abrirEditor(p, ctx); });
    acoes.appendChild(btnEditar);
    corpo.appendChild(acoes);

    if (ctx.itens.length) {
      corpo.appendChild(el('table', { class: 'tab-itens' }, [
        el('thead', {}, [el('tr', {}, [el('th', { text: 'Item' }), el('th', { text: 'Tamanhos' }), el('th', { class: 'col-num', text: 'Qtd' }), el('th', { class: 'col-num', text: 'Valor' })])]),
        el('tbody', {}, ctx.itens.map(linhaItem))
      ]));
    }

    if (ctx.patros.length) {
      corpo.appendChild(el('div', { class: 'ped-patros' }, [el('h4', { text: 'Patrocínio' })].concat(ctx.patros.map(function (s) {
        return el('div', { class: 'linha-dupla' }, [
          el('span', { text: s['Local'] + (s['Marca'] ? ' · ' + s['Marca'] : '') }),
          el('b', { text: M(s['Valor']) })
        ]);
      }))));
    }

    if (p['Observações']) corpo.appendChild(el('p', { class: 'ped-obs', text: 'Obs.: ' + p['Observações'] }));

    corpo.appendChild(el('div', { class: 'ped-parcelas' }, [
      el('div', {}, [el('small', { text: 'Até 15/12' }), el('b', { text: M(p['Parcela 15/12']) })]),
      el('div', {}, [el('small', { text: 'Até 15/01' }), el('b', { text: M(p['Parcela 15/01']) })]),
      el('div', {}, [el('small', { text: 'Total' }), el('b', { text: M(total) })])
    ]));

    corpo.appendChild(blocoPagamentos(p, id, ctx.pagos, pago));

    var det = el('details', { class: 'pedido' }, [summary, corpo]);
    if (abertos[id]) det.open = true;
    det.addEventListener('toggle', function () { abertos[id] = det.open; });
    return det;
  }

  // ---------- editor de pedido ----------
  var C = Catalogo;
  var OPCOES_ED = [
    ['novo:kit', 'Uniforme novo · Kit completo'], ['novo:camiseta', 'Uniforme novo · Só camiseta'],
    ['antigo:kit', 'Uniforme antigo · Kit completo'], ['antigo:camiseta', 'Uniforme antigo · Só camiseta'],
    ['agasalho:kit', 'Agasalho · Kit'], ['agasalho:blusa', 'Agasalho · Só blusa'], ['agasalho:calca', 'Agasalho · Só calça']
  ];
  var edId = null;

  function opcoesSelect(select, lista, valor) {
    select.innerHTML = '';
    select.appendChild(el('option', { value: '', text: 'Escolha' }));
    lista.forEach(function (o) {
      var op = el('option', { value: o[0], text: o[1] });
      select.appendChild(op);
    });
    select.value = valor || '';
    if (select.value !== (valor || '')) select.value = '';
  }

  function tamanhosDe(tabela) { return tabela.linhas.map(function (l) { return [l.t, l.t]; }); }

  function campo(rotulo, controle, classe) {
    var l = el('label', { class: classe }, [document.createTextNode(rotulo), controle]);
    return l;
  }

  function linhaEditor(pessoa) {
    var chave = pessoa.novo ? 'novo' : pessoa.antigo ? 'antigo' : pessoa.agasalho ? 'agasalho' : 'novo';
    var dado = pessoa[chave] || {};
    var selProd = el('select'), selModelo = el('select'), nome = el('input', { maxlength: '20' }),
      numero = el('input', { inputmode: 'numeric', maxlength: '3' }), t1 = el('select'), t2 = el('select'),
      qtd = el('input', { type: 'number', min: '1', max: '20' });
    opcoesSelect(selProd, OPCOES_ED, chave + ':' + (dado.opcao || 'kit'));
    opcoesSelect(selModelo, C.MODELOS.map(function (m) { return [m, m]; }), pessoa.modelo || 'Masculino');
    nome.value = pessoa.nome || '';
    numero.value = pessoa.numero || '';
    qtd.value = pessoa.qtd || 1;
    var wModelo = campo('Modelo', selModelo, 'c2'), wNumero = campo('Número', numero, 'c1'),
      wT1 = campo('', t1, 'c2'), wT2 = campo('', t2, 'c2');
    var rem = el('button', { type: 'button', class: 'ed-rem', text: 'Remover item' });
    var box = el('div', { class: 'ed-item' }, [
      campo('Produto', selProd, 'c3'), wModelo, campo('Qtd', qtd, 'c1'),
      campo('Nome', nome, 'c3'), wNumero, wT1, wT2, rem
    ]);
    var tam1 = chave === 'agasalho' ? dado.tamJaqueta : dado.tamanho;
    var tam2 = chave === 'agasalho' ? dado.tamCalca : dado.tamCalcao;

    function ajustar() {
      var pc = selProd.value.split(':'), ch = pc[0], op = pc[1];
      var ag = ch === 'agasalho';
      if (ag) selModelo.value = 'Masculino';
      var modelo = selModelo.value || 'Masculino';
      wModelo.hidden = ag;
      wNumero.hidden = ag;
      var v1 = t1.value || tam1, v2 = t2.value || tam2;
      if (ag) {
        wT1.firstChild.textContent = 'Jaqueta';
        wT2.firstChild.textContent = 'Calça';
        opcoesSelect(t1, tamanhosDe(C.TAMANHOS.jaqueta), v1);
        opcoesSelect(t2, tamanhosDe(C.TAMANHOS.calca), v2);
        wT1.hidden = op === 'calca';
        wT2.hidden = op === 'blusa';
      } else {
        wT1.firstChild.textContent = 'Camiseta';
        wT2.firstChild.textContent = modelo === 'Feminino' ? 'Shorts' : 'Calção';
        opcoesSelect(t1, tamanhosDe(C.TAMANHOS.camiseta[modelo]), v1);
        opcoesSelect(t2, tamanhosDe(C.TAMANHOS.calcao[modelo]), v2);
        wT1.hidden = false;
        wT2.hidden = op !== 'kit';
      }
      tam1 = t1.value; tam2 = t2.value;
      atualizarTotalEditor();
    }
    selProd.addEventListener('change', ajustar);
    selModelo.addEventListener('change', ajustar);
    box.addEventListener('input', atualizarTotalEditor);
    box.addEventListener('change', atualizarTotalEditor);
    nome.addEventListener('input', function () { nome.value = nome.value.toUpperCase(); });
    rem.addEventListener('click', function () { box.remove(); atualizarTotalEditor(); });

    box.lerPessoa = function () {
      var pc = selProd.value.split(':'), ch = pc[0], op = pc[1];
      var p = { nome: nome.value.trim(), numero: ch === 'agasalho' ? '' : numero.value.trim(), qtd: parseInt(qtd.value, 10) || 0,
        modelo: ch === 'agasalho' ? 'Masculino' : selModelo.value, novo: null, antigo: null, agasalho: null };
      if (!ch) return p;
      if (ch === 'agasalho') p.agasalho = { opcao: op, tamJaqueta: wT1.hidden ? '' : t1.value, tamCalca: wT2.hidden ? '' : t2.value };
      else p[ch] = { opcao: op, tamanho: t1.value, tamCalcao: wT2.hidden ? '' : t2.value };
      return p;
    };
    ajustar();
    return box;
  }

  function pedidoDoEditor() {
    return {
      responsavel: $('#ed-resp').value.trim(),
      telefone: $('#ed-tel').value.trim(),
      observacoes: $('#ed-obs').value.trim(),
      pessoas: Array.prototype.map.call(document.querySelectorAll('#ed-itens .ed-item'), function (b) { return b.lerPessoa(); }),
      patrocinios: Array.prototype.filter.call(document.querySelectorAll('#ed-patros input'), function (i) { return i.checked; })
        .map(function (i) { return { id: i.value }; }),
      marca: $('#ed-marca').value.trim()
    };
  }

  function atualizarTotalEditor() {
    if (!edId) return;
    var ped = pedidoDoEditor();
    $('#ed-total').textContent = C.moeda(C.calcularPedido(ped).total);
    $('#ed-w-marca').hidden = !ped.patrocinios.length;
  }

  function abrirEditor(p, ctx) {
    edId = String(p['ID']);
    $('#ed-id').textContent = edId;
    $('#ed-resp').value = p['Responsável'] || '';
    $('#ed-tel').value = p['Telefone'] || '';
    $('#ed-obs').value = p['Observações'] || '';
    $('#ed-erros').hidden = true;
    var itens = $('#ed-itens');
    itens.innerHTML = '';
    ctx.itens.forEach(function (i) { itens.appendChild(linhaEditor(Tabelas.itemParaPessoa(i))); });
    var patros = $('#ed-patros');
    patros.innerHTML = '';
    var marca = '';
    dados.patrocinios.forEach(function (s) {
      var dono = String(s['ID Pedido'] || '').trim();
      var info = C.patrocinioPorId(String(s['ID']));
      if (!info) return;
      var cb = el('input', { type: 'checkbox', value: info.id });
      cb.checked = dono === edId;
      if (dono === edId && s['Marca']) marca = s['Marca'];
      var ocupado = dono !== '' && dono !== edId;
      cb.disabled = ocupado;
      patros.appendChild(el('label', { class: ocupado ? 'ocupado' : '', title: ocupado ? 'Reservado pelo pedido ' + dono : '' },
        [cb, document.createTextNode(info.local + ' · ' + C.moeda(info.valor))]));
    });
    patros.onchange = atualizarTotalEditor;
    $('#ed-marca').value = marca;
    atualizarTotalEditor();
    var dlg = $('#editor');
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  }

  function fecharEditor() {
    var dlg = $('#editor');
    edId = null;
    if (dlg.close) dlg.close(); else dlg.removeAttribute('open');
  }

  function salvarEditor(e) {
    e.preventDefault();
    var ped = pedidoDoEditor();
    var erros = C.validarPedido(ped).map(function (m) { return m.replace(/^Pessoa (\d+):/, 'Item $1:'); });
    if (!ped.pessoas.length && !ped.patrocinios.length) erros = ['O pedido precisa ter pelo menos um item ou patrocínio.'];
    var box = $('#ed-erros');
    function mostrar(lista) {
      box.innerHTML = '';
      box.appendChild(el('ul', {}, lista.map(function (m) { return el('li', { text: m }); })));
      box.hidden = false;
      box.scrollIntoView({ block: 'nearest' });
    }
    if (erros.length) return mostrar(erros);
    var btn = $('#ed-salvar');
    btn.disabled = true;
    btn.textContent = 'Salvando…';
    api({ acao: 'editarPedido', id: edId, pedido: ped }).then(function (d) {
      if (d.ok) { fecharEditor(); return carregar(); }
      if (d.erro === 'patrocinio_indisponivel') mostrar(['Espaço já reservado por outro pedido: ' + d.ids.join(', ') + '.']);
      else if (d.erro === 'validacao') mostrar(d.mensagens);
      else mostrar([erroApi(d)]);
    }).catch(function () { mostrar(['Sem conexão. Tente de novo.']); })
      .then(function () { btn.disabled = false; btn.textContent = 'Salvar'; });
  }

  $('#ed-add').addEventListener('click', function () {
    var b = linhaEditor({ modelo: 'Masculino', qtd: 1, novo: { opcao: 'kit' } });
    $('#ed-itens').appendChild(b);
    b.scrollIntoView({ block: 'nearest' });
  });
  $('#ed-fechar').addEventListener('click', fecharEditor);
  $('#ed-cancelar').addEventListener('click', fecharEditor);
  $('#form-editor').addEventListener('submit', salvarEditor);

  function filtrar() {
    var q = $('#busca').value.trim().toLowerCase();
    var fs = $('#filtro-sit').value;
    var lista = $('#lista');
    var pagosPorPedido = Tabelas.pagoPorPedido(dados.pagamentos);
    lista.innerHTML = '';
    dados.pedidos.slice().reverse().forEach(function (p) {
      var id = String(p['ID']);
      var pago = pagosPorPedido[id] || 0;
      var sit = Tabelas.situacaoPagamento(p, pago);
      if (fs === 'aberto' ? sit === 'Quitado' : (fs && sit !== fs)) return;
      var itens = dados.itens.filter(function (i) { return String(i['ID Pedido']) === id; });
      var texto = [id, p['Responsável'], p['Telefone']].concat(itens.map(function (i) { return i['Nome na camiseta']; })).join(' ').toLowerCase();
      if (q && texto.indexOf(q) < 0) return;
      lista.appendChild(cartaoPedido(p, {
        pago: pago, sit: sit, itens: itens,
        patros: dados.patrocinios.filter(function (s) { return String(s['ID Pedido']) === id; }),
        pagos: dados.pagamentos.filter(function (g) { return String(g['ID Pedido']) === id; })
      }));
    });
    if (!lista.children.length) lista.appendChild(el('p', { class: 'dica', text: q || fs ? 'Nenhum pedido encontrado.' : 'Nenhum pedido ainda.' }));
  }

  function baixar() {
    if (!dados) return;
    if (typeof XLSX === 'undefined') { alert('Não foi possível carregar o gerador de Excel. Verifique a internet.'); return; }
    var wb = XLSX.utils.book_new();
    Tabelas.montarTabelas(dados).forEach(function (t) {
      var ws = XLSX.utils.aoa_to_sheet([t.colunas].concat(t.linhas));
      ws['!cols'] = t.colunas.map(function (c, i) {
        var max = t.linhas.reduce(function (m, l) { return Math.max(m, String(l[i]).length); }, c.length);
        return { wch: Math.min(40, max + 2) };
      });
      XLSX.utils.book_append_sheet(wb, ws, t.aba.slice(0, 31));
    });
    var hoje = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, 'pedidos-futfamilia-' + hoje + '.xlsx');
  }

  $('#form-login').addEventListener('submit', function (e) {
    e.preventDefault();
    senha = $('#senha').value;
    erroLogin('');
    carregar();
  });
  $('#form-pix').addEventListener('submit', function (e) {
    e.preventDefault();
    var status = $('#pix-status'), btn = $('#salvar-pix');
    btn.disabled = true;
    status.hidden = false;
    status.textContent = 'Salvando…';
    fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ acao: 'salvarPix', senha: senha, pix: $('#pix').value })
    })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d.ok) {
          $('#pix').value = d.pix;
          status.textContent = d.pix ? 'Chave PIX salva ✓' : 'Chave PIX removida. Os pedidos vão mostrar "a chave será enviada pelo WhatsApp".';
        } else {
          status.textContent = d.erro === 'senha' ? 'Senha inválida. Entre de novo.' :
            d.erro === 'acao_desconhecida' ? 'O Apps Script está desatualizado: cole o novo Code.gs e publique uma nova versão.' :
            'Não foi possível salvar: ' + (d.mensagem || d.erro);
        }
      })
      .catch(function () { status.textContent = 'Sem conexão. Tente de novo.'; })
      .then(function () { btn.disabled = false; });
  });
  $('#recarregar').addEventListener('click', carregar);
  $('#baixar').addEventListener('click', baixar);
  $('#busca').addEventListener('input', function () { if (dados) filtrar(); });
  $('#filtro-sit').addEventListener('change', function () { if (dados) filtrar(); });

  senha = lembrada();
  if (senha) carregar();
})();
