// Ambiente Apps Script falso, em memória, para testar Code.gs no Node.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function criarPlanilha() {
  const abas = {};
  function aba(nome) {
    const dados = [];
    const MAX = 1000;
    const sheet = {
      getMaxRows: () => Math.max(MAX, dados.length),
      _dados: dados,
      getName: () => nome,
      getLastRow: () => dados.length,
      getLastColumn: () => dados.reduce((m, l) => Math.max(m, l.length), 0),
      appendRow: (linha) => { dados.push(linha.slice()); return sheet; },
      getRange: (r, c, nr = 1, nc = 1) => {
        if (r + nr - 1 > Math.max(MAX, dados.length)) throw new Error('Os limites do intervalo estão fora da página');
        return {
        getValues: () => Array.from({ length: nr }, (_, i) =>
          Array.from({ length: nc }, (_, j) => ((dados[r - 1 + i] || [])[c - 1 + j] ?? ''))),
        setValues: (vals) => {
          vals.forEach((l, i) => {
            const row = (dados[r - 1 + i] = dados[r - 1 + i] || []);
            l.forEach((v, j) => { row[c - 1 + j] = v; });
          });
        },
        setValue: (v) => { const row = (dados[r - 1] = dados[r - 1] || []); row[c - 1] = v; },
        setFontWeight: () => {}, setBackground: () => {}, setFontColor: () => {}, setNumberFormat: () => {},
      }; },
      deleteRow: (r) => { dados.splice(r - 1, 1); },
      setFrozenRows: () => {}, autoResizeColumns: () => {},
    };
    return sheet;
  }
  return {
    _abas: abas,
    getSheetByName: (n) => abas[n] || null,
    insertSheet: (n) => (abas[n] = aba(n)),
  };
}

function carregar() {
  const ss = criarPlanilha();
  const props = {};
  const logs = [];
  const ctx = {
    console,
    SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (k) => (k in props ? props[k] : null),
      setProperty: (k, v) => { props[k] = String(v); },
    }) },
    LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (s) => ({ _s: s, setMimeType() { return this; } }),
    },
    Utilities: { getUuid: () => 'uuid' },
    Logger: { log: (m) => logs.push(String(m)) },
  };
  vm.createContext(ctx);
  const dir = path.join(__dirname, '..', 'apps-script');
  for (const f of ['Catalogo.gs', 'Code.gs']) {
    vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f });
  }
  return { ctx, ss, props, logs };
}

function resposta(out) { return JSON.parse(out._s); }

module.exports = { carregar, resposta };
