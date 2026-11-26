/* Auditoria da fatura do cartão: a fatura do banco (PDF, foto ou OFX/CSV) contra o que está no Grana.
   A IA só LÊ a fatura. Quem compara é o app, linha por linha, e quem decide o que muda é a pessoa:
   nada é lançado, ajustado ou apagado sem ela marcar. */
(function (G) {
  const days = (a, b) => Math.round((G.parseDate(a) - G.parseDate(b)) / 864e5);
  const monthsBetween = (a, b) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
  const INST_RX = /(?:parc(?:ela)?\.?\s*)?(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\s*$/i;
  const STOP = new Set(['compra', 'compras', 'parc', 'parcela', 'pag', 'pagto', 'com', 'www', 'ltda', 'sao', 'paulo', 'brasil', 'loja', 'store', 'debito', 'credito']);

  // nome sem o número da parcela, para comparar o "MERCADOLIVRE*LOJA 03/10" com "Mercado Livre (3/10)"
  const cleanDesc = (d) => String(d || '').replace(/\s*\(\d+\/\d+\)\s*$/, '').replace(INST_RX, '').trim();
  // fatura vem em CAIXA ALTA ("AMAZON MKTPLACE"); no Grana fica "Amazon Mktplace"
  const pretty = (d) => (d === d.toUpperCase() ? d.toLowerCase().replace(/(^|[\s*.\-/])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) : d);
  const tokens = (d) => G.norm(cleanDesc(d)).replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !STOP.has(w));
  // quanto dois nomes se parecem (0 a 1): palavras em comum, inclusive uma contida na outra ("ifood" × "ifoodcom")
  const sim = (a, b) => {
    const A = tokens(a), B = tokens(b);
    if (!A.length || !B.length) return 0;
    const hit = A.filter((w) => B.some((v) => v === w || (w.length >= 4 && v.includes(w)) || (v.length >= 4 && w.includes(v)))).length;
    return hit / Math.min(A.length, B.length);
  };

  G.openAudit = (accId, key) => {
    const a = G.acc(accId), hasKey = !!G.state.settings.geminiKey;
    const s = G.sheet(`<div class="add-head"><button class="icon-btn" data-close>${G.icon('x')}</button><h3 class="sheet-title" style="margin:0">Conferir com o banco</h3><span style="width:40px"></span></div>
      <p class="muted">Envie a fatura de <b>${G.monthName(key)}</b> do ${G.esc(a.name)} como ela veio do banco. O Grana compara linha por linha com o que está lançado e mostra o que falta, o que sobra e o que está com valor diferente. Você escolhe o que ajustar.</p>
      <div class="scan-actions">
        ${hasKey ? `<label class="btn primary big">${G.icon('file', 20)} PDF ou fotos da fatura<input type="file" accept="application/pdf,image/*" multiple hidden id="auAi"></label>` : ''}
        <label class="btn ${hasKey ? 'ghost' : 'primary'} big">${G.icon('upload', 20)} Arquivo OFX ou CSV<input type="file" accept=".ofx,.qfx,.csv,.txt" hidden id="auFile"></label>
      </div>
      ${hasKey ? '<p class="muted small center">Fotos: dá para escolher todas as páginas de uma vez.</p>'
        : `<div class="engine-note">${G.icon('info', 18)}<span>Para ler a fatura em <b>PDF ou foto</b>, ative a IA grátis em <a href="#" id="auKey">Ajustes → Leitura inteligente</a>. O arquivo OFX ou CSV (exportado no app do banco) funciona sem IA.</span></div>`}
      <p class="muted small">${G.icon('lock', 13)} O PDF ou a foto vai só para a IA do Google, com a sua chave, para ser lido. O resultado fica neste aparelho.</p>`, { wide: true });
    const k = s.el.querySelector('#auKey');
    if (k) k.onclick = (e) => { e.preventDefault(); s.close(); G.go('settings'); setTimeout(() => G.openAiSetup(), 300); };
    const ai = s.el.querySelector('#auAi');
    if (ai) ai.onchange = (e) => { const files = [...e.target.files]; if (!files.length) return; s.close(); run(a, key, () => readWithAi(a, key, files)); };
    s.el.querySelector('#auFile').onchange = (e) => { const file = e.target.files[0]; if (!file) return; s.close(); run(a, key, () => readFile(file)); };
  };

  async function run(a, key, read) {
    const busy = G.sheet(`<div class="scan-busy"><div class="scan-anim">${G.icon('scan', 46)}<i></i></div>
      <h3 class="sheet-title">Lendo a fatura…</h3><p class="muted">Separando cada lançamento. Leva alguns segundos.</p></div>`);
    try {
      const st = await read();
      busy.close();
      if (!st.items.length) throw new Error('Não encontrei lançamentos nessa fatura. Confira se é a fatura do cartão (não o extrato da conta).');
      review(a, detectKey(a, key, st), key, st);
    } catch (e) {
      console.error(e);
      busy.close();
      G.sheet(`<div class="center"><div class="big-ic warn">${G.icon('alert', 36)}</div><h3 class="sheet-title">Não consegui conferir</h3><p class="muted">${G.esc(e.message || String(e))}</p>
        <div class="row-btns"><button class="btn ghost" data-close>Fechar</button><button class="btn primary" id="again">Tentar de novo</button></div></div>`).el.querySelector('#again').onclick = () => { G.closeTopSheet(); G.openAudit(a.id, key); };
    }
  }

  // ---------- leitura ----------
  function prompt(a, key) {
    const exp = G.cats('expense').map((c) => c.id + ' = ' + c.name).join('; ');
    return `Você lê FATURAS DE CARTÃO DE CRÉDITO do Brasil. Leia o documento (PDF ou fotos das páginas) e devolva SOMENTE um JSON válido.
A fatura esperada fecha por volta de ${G.invoiceClosing(a, key)} e vence por volta de ${G.invoiceDue(a, key)}.

Formato:
{
 "issuer": "banco ou emissor",
 "closingDate": "AAAA-MM-DD" ou null,
 "dueDate": "AAAA-MM-DD" ou null,
 "total": valor total desta fatura (o valor a pagar) em reais, ou null,
 "items": [ { "date": "AAAA-MM-DD", "desc": "descrição como aparece na fatura, sem o número da parcela", "amount": valor em reais, SEMPRE positivo, "type": "purchase" | "fee" | "credit" | "payment", "installment": { "n": parcela atual, "total": número de parcelas } ou null, "category": "id" } ]
}
Regras:
- Liste TODOS os lançamentos DESTA fatura, de todos os cartões (titular e adicionais), em todas as páginas.
- NÃO inclua: seções de próximas faturas, compras parceladas futuras, limites, resumo, saldo anterior, pagamento mínimo, opções de parcelamento da fatura.
- purchase = compra, inclusive parcela (ex.: "03/10", "PARC 03/10"); fee = anuidade, IOF, juros, encargos, multa, tarifa, seguro do cartão; credit = estorno, crédito, devolução, cashback; payment = pagamento recebido da fatura anterior.
- Compras internacionais: use o valor já convertido em reais (com o IOF numa linha "fee" se a fatura separar).
- A fatura costuma mostrar só dia e mês: deduza o ano pela data de fechamento; compra de dezembro numa fatura que fecha em janeiro é do ano anterior. Parcela usa a data da compra original que a fatura mostra.
- installment: só quando a linha mostra a parcela. n = parcela atual, total = número de parcelas.
- category: um id de DESPESA desta lista: ${exp}. Taxas e juros = tarifas.
- Valores em número com ponto decimal (12.5), nunca texto. Não invente linhas.`;
  }

  async function readWithAi(a, key, files) {
    const parts = [];
    for (const f of files) {
      if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) parts.push({ mime: 'application/pdf', data: await G.fileToBase64(f) });
      else parts.push({ mime: 'image/jpeg', data: (await G.shrinkImage(f, 2000)).base64 });
    }
    const r = await G.geminiJSON(prompt(a, key), parts);
    const cents = (v) => Math.round(Math.abs(Number(v) || 0) * 100);
    const items = (r.items || []).map((x) => {
      const type = ['purchase', 'fee', 'credit', 'payment'].includes(x.type) ? x.type : 'purchase';
      let inst = x.installment && Number(x.installment.total) > 1 ? { n: Number(x.installment.n) || 1, total: Number(x.installment.total) } : null;
      if (!inst) inst = instOf(x.desc);
      return { date: /^\d{4}-\d{2}-\d{2}$/.test(x.date || '') ? x.date : null, desc: pretty(cleanDesc(x.desc)) || 'Lançamento', amount: cents(x.amount),
        sign: type === 'payment' ? 'payment' : type === 'credit' ? 'credit' : 'charge', fee: type === 'fee', inst,
        category: G.cats('expense').some((c) => c.id === x.category) ? x.category : null };
    }).filter((x) => x.amount > 0);
    return { items, total: r.total != null ? cents(r.total) : null, due: /^\d{4}-\d{2}-\d{2}$/.test(r.dueDate || '') ? r.dueDate : null, source: 'ai' };
  }

  async function readFile(file) {
    const buf = await file.arrayBuffer();
    let text = new TextDecoder('utf-8').decode(buf);
    if (text.includes('�')) text = new TextDecoder('windows-1252').decode(buf);
    const rows = /<OFX>|OFXHEADER/i.test(text) ? G.parseOFX(text) : G.parseCSV(text);
    // fatura em OFX traz compra negativa; em CSV costuma vir positiva. Vale o sinal da maioria.
    const neg = rows.filter((r) => r.amount < 0).length >= rows.length / 2;
    const items = rows.map((r) => {
      const charge = neg ? r.amount < 0 : r.amount > 0;
      const pay = !charge && /pagamento|pgto|pagto|pag\.? fatura/i.test(G.norm(r.desc));
      return { date: r.date, desc: pretty(cleanDesc(r.desc)) || 'Lançamento', amount: Math.abs(r.amount), sign: charge ? 'charge' : pay ? 'payment' : 'credit',
        fee: /iof|anuidade|juros|encargo|multa|tarifa/i.test(G.norm(r.desc)), inst: instOf(r.desc), category: null };
    }).filter((x) => x.amount > 0);
    return { items, total: null, due: null, source: 'file' };
  }
  function instOf(desc) {
    const m = String(desc || '').match(INST_RX);
    if (!m) return null;
    const n = Number(m[1]), total = Number(m[2]);
    return total > 1 && n >= 1 && n <= total ? { n, total } : null;
  }

  // a fatura enviada é a do vencimento que ela traz (a pessoa pode ter aberto o mês ao lado)
  function detectKey(a, key, st) {
    if (!st.due) return key;
    for (const i of [0, -1, 1, -2, 2, -3, 3]) { const k = G.addMonths(key, i); if (Math.abs(days(G.invoiceDue(a, k), st.due)) <= 5) return k; }
    return key;
  }

  // ---------- comparação ----------
  function reconcile(a, key, st) {
    const inv = G.invoice(a.id, key);
    const app = inv.items.map((t) => ({ t, sign: 'charge' })).concat(inv.credits.map((t) => ({ t, sign: 'credit' })));
    const lines = st.items.filter((x) => x.sign !== 'payment');
    const used = new Set(), matchedLine = new Set(), ok = [], diff = [];
    const instMatch = (l, t) => l.inst && t.installment && l.inst.n === t.installment.n && l.inst.total === t.installment.total;
    const near = (l, t) => (l.date ? Math.abs(days(l.date, t.date)) : 99);
    const pass = (accept, kind) => {
      lines.forEach((l, i) => {
        if (matchedLine.has(i)) return;
        let best = null, bestScore = -1;
        for (const c of app) {
          if (used.has(c.t.id) || c.sign !== l.sign || !accept(l, c.t)) continue;
          const sc = sim(l.desc, c.t.desc) * 2 + (instMatch(l, c.t) ? 1 : 0) - Math.min(near(l, c.t), 60) / 30;
          if (sc > bestScore) { bestScore = sc; best = c.t; }
        }
        if (!best) return;
        used.add(best.id); matchedLine.add(i);
        (kind === 'ok' ? ok : diff).push({ line: l, t: best, on: true });
      });
    };
    // 1º mesmo valor e algum sinal de que é a mesma compra; 2º mesmo valor; 3º mesmo nome com valor diferente
    pass((l, t) => t.amount === l.amount && (sim(l.desc, t.desc) >= 0.34 || near(l, t) <= 3 || instMatch(l, t)), 'ok');
    pass((l, t) => t.amount === l.amount, 'ok');
    pass((l, t) => t.amount !== l.amount && (sim(l.desc, t.desc) >= 0.5 || instMatch(l, t)) && t.amount < l.amount * 3 && l.amount < t.amount * 3, 'diff');
    // o que sobrou da fatura: está em outra fatura do Grana (perto) ou falta de verdade
    const others = G.state.tx.filter((t) => t.accountId === a.id && (t.type === 'expense' || t.type === 'income') && !used.has(t.id)
      && Math.abs(monthsBetween(G.txInvoiceKey(a, t), key)) <= 2 && G.txInvoiceKey(a, t) !== key);
    const wrong = [], missing = [];
    lines.forEach((l, i) => {
      if (matchedLine.has(i)) return;
      const t = others.find((x) => !used.has(x.id) && (x.type === 'income') === (l.sign === 'credit') && x.amount === l.amount && (sim(l.desc, x.desc) >= 0.34 || instMatch(l, x)));
      if (t) { used.add(t.id); wrong.push({ line: l, t, from: G.txInvoiceKey(a, t), on: true }); return; }
      missing.push({ line: l, on: true, rest: true, categoryId: l.sign === 'credit' ? 'reembolso' : l.fee ? 'tarifas' : (G.suggestCategory(l.desc, 'expense') || l.category || 'outros') });
    });
    const extra = app.filter((c) => !used.has(c.t.id)).map((c) => ({ t: c.t, action: 'keep' }));
    const payments = st.items.filter((x) => x.sign === 'payment');
    return { inv, ok, diff, wrong, missing, extra, payments };
  }

  // ---------- revisão ----------
  function review(a, key, askedKey, st) {
    const R = reconcile(a, key, st);
    const bankTotal = st.total != null ? st.total : G.sum(st.items.filter((x) => x.sign === 'charge'), (x) => x.amount) - G.sum(st.items.filter((x) => x.sign === 'credit'), (x) => x.amount);
    const s = G.sheet(`<div class="add-head"><button class="icon-btn" data-close>${G.icon('x')}</button><h3 class="sheet-title" style="margin:0">Fatura de ${G.monthName(key)}</h3><span style="width:40px"></span></div>
      ${key !== askedKey ? `<div class="info-box">${G.icon('info', 18)}<span>Pelo vencimento, esta é a fatura de <b>${G.monthName(key)}</b> (você abriu ${G.monthName(askedKey)}). A conferência é contra ela.</span></div>` : ''}
      <div id="auSum"></div><div id="auList"></div>
      <div class="add-foot"><button class="btn primary big" id="auOk"></button></div>`, { wide: true, full: true });
    const el = s.el;
    const sgn = (l) => (l.sign === 'credit' ? -1 : 1);
    const appSigned = (t) => (t.type === 'income' ? -t.amount : t.amount);
    // o total do Grana depois do que está marcado: é a resposta para "vai fechar?"
    const after = () => {
      let v = R.inv.total;
      R.missing.forEach((m) => { if (m.on) v += sgn(m.line) * m.line.amount; });
      R.diff.forEach((d) => { if (d.on) v += sgn(d.line) * d.line.amount - appSigned(d.t); });
      R.wrong.forEach((w) => { if (w.on) v += appSigned(w.t); });
      R.extra.forEach((x) => { if (x.action !== 'keep') v -= appSigned(x.t); });
      return v;
    };
    const count = () => R.missing.filter((m) => m.on).length + R.diff.filter((d) => d.on).length + R.wrong.filter((w) => w.on).length + R.extra.filter((x) => x.action !== 'keep').length;
    const line = (l) => `${l.date ? G.shortDate(l.date) : ''}${l.inst ? ` · parcela ${l.inst.n}/${l.inst.total}` : ''}`;

    const paintSum = () => {
      const now = R.inv.total, fut = after(), gap = bankTotal - now, gapAfter = bankTotal - fut;
      el.querySelector('#auSum').innerHTML = `<div class="card aud-sum">
        <div><small>Fatura do banco</small><b>${G.money(bankTotal)}</b></div>
        <div><small>No Grana hoje</small><b>${G.money(now)}</b></div>
        <div class="aud-gap ${gap ? 'bad' : 'good'}"><small>Diferença</small><b>${gap ? G.money(gap, { force: true }) : 'nenhuma'}</b></div>
        ${count() ? `<div class="aud-after ${gapAfter ? 'bad' : 'good'}">${G.icon(gapAfter ? 'alert' : 'check', 16)}<span>Com os ajustes marcados: <b>${G.money(fut)}</b>${gapAfter ? ` — ainda faltam ${G.money(Math.abs(gapAfter), { force: true })} para bater` : ' — bate com o banco'}</span></div>` : ''}
        <div class="aud-counts"><span class="pill ok">${R.ok.length} conferem</span>${R.missing.length ? `<span class="pill late">${R.missing.length} faltam</span>` : ''}${R.diff.length ? `<span class="pill due">${R.diff.length} com valor diferente</span>` : ''}${R.wrong.length ? `<span class="pill due">${R.wrong.length} em outra fatura</span>` : ''}${R.extra.length ? `<span class="pill">${R.extra.length} só no Grana</span>` : ''}</div>
        ${st.total == null ? '<p class="muted small">O arquivo não traz o total: o total do banco é a soma das linhas.</p>' : ''}</div>`;
      const n = count(), b = el.querySelector('#auOk');
      b.textContent = n ? `Aplicar ${n} ajuste${n > 1 ? 's' : ''}` : 'Concluir conferência';
    };

    const paintList = () => {
      const box = el.querySelector('#auList');
      let h = '';
      if (R.missing.length) h += `<div class="sec-label">Faltam no Grana (${R.missing.length})</div><p class="muted small">Estão na fatura do banco e não estão lançados. Marcados para lançar — toque no ícone para trocar a categoria.</p>
        <div class="card flush">${R.missing.map((m, i) => `<div class="item-row ${m.on ? '' : 'off'}"><input type="checkbox" data-mi="${i}" ${m.on ? 'checked' : ''}>
          <button class="item-cat" data-mc="${i}">${G.catBadge(G.cat(m.categoryId), 32)}</button>
          <div class="item-main"><span class="tx-title">${G.esc(m.line.desc)}</span><small>${line(m.line)} · ${G.esc(G.cat(m.categoryId).name)}${m.line.sign === 'credit' ? ' · crédito/estorno' : ''}</small>
          ${m.line.inst && m.line.inst.n < m.line.inst.total ? `<label class="aud-rest"><input type="checkbox" data-mr="${i}" ${m.rest ? 'checked' : ''}> Lançar também as próximas ${m.line.inst.total - m.line.inst.n} parcelas</label>` : ''}</div>
          <b class="${m.line.sign === 'credit' ? 'pos' : 'neg'}">${G.money(m.line.amount, { force: true })}</b></div>`).join('')}</div>`;
      if (R.diff.length) h += `<div class="sec-label">Valor diferente (${R.diff.length})</div><p class="muted small">A mesma compra, com outro valor no banco. Marcado = ajustar para o valor do banco${R.diff.some((d) => d.t.installment) ? ' (numa parcelada, as próximas parcelas também)' : ''}.</p>
        <div class="card flush">${R.diff.map((d, i) => `<div class="item-row ${d.on ? '' : 'off'}"><input type="checkbox" data-di="${i}" ${d.on ? 'checked' : ''}>
          ${G.catBadge(G.cat(d.t.categoryId), 32)}
          <div class="item-main"><span class="tx-title">${G.esc(G.baseName(d.t))}</span><small>no Grana ${G.money(d.t.amount, { force: true })} · no banco «${G.esc(d.line.desc)}»</small></div>
          <span class="aud-val"><s>${G.money(d.t.amount, { force: true })}</s><b>${G.money(d.line.amount, { force: true })}</b></span></div>`).join('')}</div>`;
      if (R.wrong.length) h += `<div class="sec-label">Lançados em outra fatura (${R.wrong.length})</div><p class="muted small">No banco caíram nesta fatura; no Grana estão em outra. Marcado = trazer para esta${R.wrong.some((w) => w.t.installment) ? ' (numa parcelada, todas as parcelas andam juntas)' : ''}.</p>
        <div class="card flush">${R.wrong.map((w, i) => `<div class="item-row ${w.on ? '' : 'off'}"><input type="checkbox" data-wi="${i}" ${w.on ? 'checked' : ''}>
          ${G.catBadge(G.cat(w.t.categoryId), 32)}
          <div class="item-main"><span class="tx-title">${G.esc(G.baseName(w.t))}${w.t.installment ? ` (${w.t.installment.n}/${w.t.installment.total})` : ''}</span><small>está na fatura de ${G.monthName(w.from, false)} → vem para ${G.monthName(key, false)}</small></div>
          <b>${G.money(w.t.amount, { force: true })}</b></div>`).join('')}</div>`;
      if (R.extra.length) h += `<div class="sec-label">Só no Grana (${R.extra.length})</div><p class="muted small">Estão lançados nesta fatura e não aparecem na do banco. Pode ser compra que o banco jogou para a próxima fatura, lançamento repetido ou um erro de leitura — confira antes de apagar.</p>
        <div class="card flush">${R.extra.map((x, i) => `<div class="item-row aud-extra">${G.catBadge(G.cat(x.t.categoryId), 32)}
          <div class="item-main"><span class="tx-title">${G.esc(x.t.desc || G.cat(x.t.categoryId).name)}</span><small>${G.shortDate(x.t.date)} · ${G.money(x.t.amount, { force: true })}${x.t.type === 'income' ? ' · crédito' : ''}</small>
          <div class="seg">${[['keep', 'Manter'], ['move', 'Próxima'], ['del', 'Apagar']].map(([v, lb]) => `<button data-xi="${i}" data-v="${v}" class="${x.action === v ? 'on' : ''}">${lb}</button>`).join('')}</div></div></div>`).join('')}</div>`;
      if (R.ok.length) h += `<details class="aud-ok"><summary>${G.icon('check', 16)} ${R.ok.length} lançamento${R.ok.length > 1 ? 's' : ''} conferem com o banco</summary>
        <div class="card flush">${R.ok.map((o) => `<div class="item-row">${G.catBadge(G.cat(o.t.categoryId), 28)}<div class="item-main"><span class="tx-title">${G.esc(G.baseName(o.t))}${o.t.installment ? ` (${o.t.installment.n}/${o.t.installment.total})` : ''}</span><small>banco: ${G.esc(o.line.desc)}</small></div><b>${G.money(o.t.amount, { force: true })}</b></div>`).join('')}</div></details>`;
      if (R.payments.length) h += `<p class="muted small aud-pay">${G.icon('info', 13)} ${R.payments.length === 1 ? 'O pagamento' : `${R.payments.length} pagamentos`} da fatura anterior (${G.money(G.sum(R.payments, (p) => p.amount))}) ${R.payments.length === 1 ? 'aparece' : 'aparecem'} na fatura do banco e não ${R.payments.length === 1 ? 'entra' : 'entram'} na conta das compras.</p>`;
      if (!R.missing.length && !R.diff.length && !R.wrong.length && !R.extra.length) h += `<div class="card"><div class="empty small">${G.icon('check', 30)}<p>Tudo confere: cada lançamento do banco está no Grana, com o mesmo valor.</p></div></div>`;
      box.innerHTML = h;
      const re = () => { paintList(); paintSum(); };
      G.$$('[data-mi]', box).forEach((c) => (c.onchange = () => { R.missing[c.dataset.mi].on = c.checked; re(); }));
      G.$$('[data-mr]', box).forEach((c) => (c.onchange = () => { R.missing[c.dataset.mr].rest = c.checked; }));
      G.$$('[data-di]', box).forEach((c) => (c.onchange = () => { R.diff[c.dataset.di].on = c.checked; re(); }));
      G.$$('[data-wi]', box).forEach((c) => (c.onchange = () => { R.wrong[c.dataset.wi].on = c.checked; re(); }));
      G.$$('[data-xi]', box).forEach((b) => (b.onclick = () => { R.extra[b.dataset.xi].action = b.dataset.v; re(); }));
      G.$$('[data-mc]', box).forEach((b) => (b.onclick = () => {
        const m = R.missing[b.dataset.mc], kind = m.line.sign === 'credit' ? 'income' : 'expense';
        G.pickCat(kind, m.categoryId, (id) => {
          // o mesmo nome recebe a mesma categoria na lista inteira
          R.missing.forEach((x) => { if (G.norm(x.line.desc) === G.norm(m.line.desc) && x.line.sign === m.line.sign) x.categoryId = id; });
          paintList();
        });
      }));
    };
    paintSum(); paintList();

    el.querySelector('#auOk').onclick = () => {
      const n = count();
      G.snapshot();
      apply(a, key, R);
      a.audited = a.audited || {};
      a.audited[key] = { at: G.today(), bank: bankTotal };
      G.save(); G.render(); s.close();
      G.toast(n ? `Fatura conferida: ${n} ajuste${n > 1 ? 's' : ''} aplicado${n > 1 ? 's' : ''}` : 'Fatura conferida', n ? { undo: true, icon: 'check' } : { icon: 'check' });
      setTimeout(() => G.openInvoice(a.id, key), 250);
    };
  }

  // ---------- aplicar ----------
  function setAmount(t, v) {
    if (t.splits && t.splits.length && t.amount) {
      const k = v / t.amount; let acc = 0;
      t.splits.forEach((sp, i) => { sp.amount = i === t.splits.length - 1 ? v - acc : Math.round(sp.amount * k); acc += sp.amount; });
    }
    t.amount = v;
  }
  // anda com a compra inteira (todas as parcelas) — a mesma conta do "mover" da compra parcelada
  function shift(a, t, k) {
    const list = t.installment ? G.planOf(t.installment.group) : [t];
    const day = Math.max(...list.map((x) => Number(x.date.slice(8, 10))));
    list.forEach((x) => { x.invoice = G.addMonths(G.txInvoiceKey(a, x), k); x.date = G.dateInMonth(G.addMonths(G.monthKey(x.date), k), day); });
  }
  function apply(a, key, R) {
    for (const m of R.missing) {
      if (!m.on) continue;
      const l = m.line, date = l.date || G.invoiceClosing(a, key);
      if (l.sign === 'credit') { G.addTx({ type: 'income', amount: l.amount, date, desc: l.desc, categoryId: m.categoryId, accountId: a.id, invoice: key, source: 'audit' }); continue; }
      if (l.inst) {
        const group = G.uid(), last = m.rest ? l.inst.total : l.inst.n, day = Number(date.slice(8, 10));
        for (let n = l.inst.n; n <= last; n++) {
          const off = n - l.inst.n;
          G.addTx({ type: 'expense', amount: l.amount, date: off ? G.dateInMonth(G.addMonths(G.monthKey(date), off), day) : date, desc: `${l.desc} (${n}/${l.inst.total})`,
            categoryId: m.categoryId, accountId: a.id, invoice: G.addMonths(key, off), installment: { group, n, total: l.inst.total }, source: 'audit' });
        }
      } else G.addTx({ type: 'expense', amount: l.amount, date, desc: l.desc, categoryId: m.categoryId, accountId: a.id, invoice: key, source: 'audit' });
    }
    for (const d of R.diff) {
      if (!d.on) continue;
      const old = d.t.amount;
      // parcelada: esta e as próximas com o mesmo valor antigo (as já pagas ficam como estão)
      const list = d.t.installment ? G.planOf(d.t.installment.group).filter((x) => x.installment.n >= d.t.installment.n && x.amount === old) : [d.t];
      list.forEach((x) => setAmount(x, d.line.amount));
    }
    for (const w of R.wrong) if (w.on) shift(a, w.t, monthsBetween(w.from, key));
    for (const x of R.extra) {
      if (x.action === 'move') { if (x.t.installment) shift(a, x.t, 1); else x.t.invoice = G.addMonths(key, 1); }
      else if (x.action === 'del') G.state.tx = G.state.tx.filter((y) => y.id !== x.t.id);
    }
  }

  // para testes e para a tela: a comparação sozinha, sem tela
  G.auditReconcile = (accId, key, st) => reconcile(G.acc(accId), key, st);
})(window.G);
