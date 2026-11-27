(function () {
  var $ = function (s) { return document.querySelector(s); };
  var dados = null;
  var senha = '';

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
    if (document.activeElement !== $('#pix')) $('#pix').value = (dados.config && dados.config.pix) || '';
    $('#atualizado').textContent = 'Atualizado às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    filtrar();
  }

  function filtrar() {
    var M = Catalogo.moeda;
    var q = $('#busca').value.trim().toLowerCase();
    var lista = $('#lista');
    lista.innerHTML = '';
    var pedidos = dados.pedidos.slice().reverse();
    pedidos.forEach(function (p) {
      var id = String(p['ID']);
      var itens = dados.itens.filter(function (i) { return String(i['ID Pedido']) === id; });
      var patros = dados.patrocinios.filter(function (s) { return String(s['ID Pedido']) === id; });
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
      lista.appendChild(el('details', { class: 'pedido' }, [
        el('summary', {}, [
          el('strong', { text: id + ' · ' + p['Responsável'] }),
          el('span', { text: p['Telefone'] + ' · ' + Tabelas.dataBR(p['Data']) + ' · ' + M(p['Total']) })
        ]),
        el('ul', {}, linhas)
      ]));
    });
    if (!lista.children.length) lista.appendChild(el('p', { class: 'dica', text: q ? 'Nenhum pedido encontrado.' : 'Nenhum pedido ainda.' }));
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

  senha = lembrada();
  if (senha) carregar();
})();
