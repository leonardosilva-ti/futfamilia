/* Editor de um item do pedido (produto, modelo, nome, número, tamanhos, quantidade).
 * Usado pelo painel (admin.js) e pela página do cliente (meu-pedido.js).
 * EditorItens.linha(pessoa, aoMudar) -> elemento com .lerPessoa() */
var EditorItens = (function () {
  var C = Catalogo;

  function el(tag, attrs, filhos) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') e.textContent = attrs[k]; else if (k === 'class') e.className = attrs[k]; else e.setAttribute(k, attrs[k]);
    });
    (filhos || []).forEach(function (f) { if (f) e.appendChild(f); });
    return e;
  }

  var OPCOES_ED = [
    ['novo:kit', 'Uniforme novo · Kit completo'], ['novo:camiseta', 'Uniforme novo · Só camiseta'],
    ['antigo:kit', 'Uniforme antigo · Kit completo'], ['antigo:camiseta', 'Uniforme antigo · Só camiseta'],
    ['agasalho:kit', 'Agasalho · Kit'], ['agasalho:blusa', 'Agasalho · Só blusa'], ['agasalho:calca', 'Agasalho · Só calça']
  ];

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

  function linha(pessoa, aoMudar) {
    aoMudar = aoMudar || function () {};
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
      aoMudar();
    }
    selProd.addEventListener('change', ajustar);
    selModelo.addEventListener('change', ajustar);
    box.addEventListener('input', aoMudar);
    box.addEventListener('change', aoMudar);
    nome.addEventListener('input', function () { nome.value = nome.value.toUpperCase(); });
    rem.addEventListener('click', function () { box.remove(); aoMudar(); });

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

  return { linha: linha, OPCOES: OPCOES_ED };
})();
