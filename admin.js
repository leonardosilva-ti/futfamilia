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

  function filtrar() {
    var M = Catalogo.moeda;
    var q = $('#busca').value.trim().toLowerCase();
    var fs = $('#filtro-sit').value;
    var lista = $('#lista');
    var pagosPorPedido = Tabelas.pagoPorPedido(dados.pagamentos);
    lista.innerHTML = '';
    var pedidos = dados.pedidos.slice().reverse();
    pedidos.forEach(function (p) {
      var id = String(p['ID']);
      var pago = pagosPorPedido[id] || 0;
      var sit = Tabelas.situacaoPagamento(p, pago);
      if (fs === 'aberto' ? sit === 'Quitado' : (fs && sit !== fs)) return;
      var itens = dados.itens.filter(function (i) { return String(i['ID Pedido']) === id; });
      var patros = dados.patrocinios.filter(function (s) { return String(s['ID Pedido']) === id; });
      var pagos = dados.pagamentos.filter(function (g) { return String(g['ID Pedido']) === id; });
      var texto = [id, p['Responsável'], p['Telefone']].concat(itens.map(function (i) { return i['Nome na camiseta']; })).join(' ').toLowerCase();
      if (q && texto.indexOf(q) < 0) return;
      var linhas = itens.map(function (i) {
        var t = (Number(i['Qtd']) > 1 ? i['Qtd'] + '× ' : '') + [i['Nome na camiseta'], i['Número'] ? '#' + i['Número'] : '', i['Modelo'], i['Produto'], i['Opção'],
          i['Tamanho'] && i['Tamanho'] !== '-' ? 'Tam. ' + i['Tamanho'] : '', i['Tam. calção'] && i['Tam. calção'] !== '-' ? 'Calção/calça ' + i['Tam. calção'] : '']
          .filter(Boolean).join(' · ') + ': ' + M(i['Valor total']);
        return el('li', { text: t });
      }).concat(patros.map(function (s) {
        return el('li', { text: 'Patrocínio ' + s['Local'] + ' (' + s['Marca'] + '): ' + M(s['Valor']) });
      }));
      if (p['Observações']) linhas.push(el('li', { text: 'Obs.: ' + p['Observações'] }));
      var det = el('details', { class: 'pedido' }, [
        el('summary', {}, [
          el('strong', {}, [document.createTextNode(id + ' · ' + p['Responsável']),
            el('span', { class: 'sit sit-' + sit.split(' ')[0], text: sit })]),
          el('span', { text: p['Telefone'] + ' · ' + Tabelas.dataBR(p['Data']) + ' · ' + M(pago) + ' de ' + M(p['Total']) })
        ]),
        el('ul', {}, linhas),
        blocoPagamentos(p, id, pagos, pago)
      ]);
      if (abertos[id]) det.open = true;
      det.addEventListener('toggle', function () { abertos[id] = det.open; });
      lista.appendChild(det);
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
