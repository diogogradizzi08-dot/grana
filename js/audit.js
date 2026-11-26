/* Auditoria da fatura do cartão: a fatura do banco (PDF, foto ou OFX/CSV) contra o que está no Grana.
   A IA só LÊ a fatura. Quem compara é o app, linha por linha, e quem decide o que muda é a pessoa:
   nada é lançado, ajustado ou apagado sem ela tocar em Aplicar.
   A FATURA DO BANCO É A VERDADE: com as sugestões de fábrica, depois de aplicar, a fatura do Grana
   fica com exatamente o total do banco. O que está no Grana e não está no banco sai (marcado para
   apagar), e uma diferença de total que as linhas não explicam entra como ajuste.
   Toda conferência guarda como era antes, para poder ser desfeita. */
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

  // a tela "Importar extrato" manda para cá o arquivo de um CARTÃO: cartão não se importa às cegas, se confere
  G.openAuditRows = (accId, rows) => {
    const a = G.acc(accId), st = rowsToStatement(rows);
    if (!st.items.length) { G.toast('Não encontrei lançamentos nesse arquivo', { icon: 'alert' }); return; }
    // a fatura é a da compra mais recente à vista (parcela antiga traz a data da compra original)
    const recent = st.items.filter((x) => x.sign === 'charge' && !x.inst && x.date).map((x) => x.date).sort().pop()
      || st.items.map((x) => x.date).filter(Boolean).sort().pop() || G.today();
    const key = G.invoiceKey(a, recent);
    review(a, key, key, st);
  };

  async function run(a, key, read) {
    const busy = G.sheet(`<div class="scan-busy"><div class="scan-anim">${G.icon('scan', 46)}<i></i></div>
      <h3 class="sheet-title" id="auBusyT">Lendo a fatura…</h3><p class="muted" id="auBusyS">Separando cada lançamento. Leva alguns segundos.</p></div>`);
    busyMsg = (t, sub) => { const x = busy.el.querySelector('#auBusyT'), y = busy.el.querySelector('#auBusyS'); if (x) x.textContent = t; if (y) y.textContent = sub; };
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

  let busyMsg = () => {};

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
- Valores em número com ponto decimal (12.5), nunca texto. Não invente linhas.
- CONFIRA antes de responder: a soma das compras e taxas, menos os créditos, deve chegar ao total da fatura (descontado o saldo anterior e o pagamento, se a fatura os mostrar). Se não chegar, volte às páginas e procure o que faltou: cartão adicional, compras internacionais, IOF, parcelas, anuidade, juros.`;
  }
  // segunda leitura: só o que a primeira deixou passar
  function promptMissing(a, key, found, total, sum) {
    const list = found.map((x) => `${x.date || '?'} | ${x.desc} | ${(x.amount / 100).toFixed(2)}${x.sign === 'credit' ? ' (crédito)' : ''}`).join('\n');
    return prompt(a, key) + `

ATENÇÃO — SEGUNDA LEITURA. Numa primeira leitura destes mesmos arquivos foram encontrados os lançamentos abaixo, somando R$ ${(sum / 100).toFixed(2)}, mas o total da fatura é R$ ${(total / 100).toFixed(2)} (faltam R$ ${((total - sum) / 100).toFixed(2)}).
Releia TODAS as páginas com atenção e devolva no mesmo formato SOMENTE os lançamentos desta fatura que NÃO estão nesta lista (se houver dois lançamentos iguais na fatura e só um na lista, devolva o outro). Inclua também "explain": uma frase curta em português dizendo o que explica a diferença (ex.: "saldo anterior não pago de R$ 300,00", "juros do rotativo").
Lista já encontrada:
${list}`;
  }

  async function readWithAi(a, key, files) {
    const parts = [];
    for (const f of files) {
      if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) parts.push({ mime: 'application/pdf', data: await G.fileToBase64(f) });
      else parts.push({ mime: 'image/jpeg', data: (await G.shrinkImage(f, 2000)).base64 });
    }
    const r = await G.geminiJSON(prompt(a, key), parts);
    // número que vier como texto ("10.168,00") também vale
    const cents = (v) => (typeof v === 'number' ? Math.round(Math.abs(v) * 100) : Math.abs(G.parseMoney(String(v || ''))));
    const norm = (list) => (list || []).map((x) => {
      const type = ['purchase', 'fee', 'credit', 'payment'].includes(x.type) ? x.type : 'purchase';
      let inst = x.installment && Number(x.installment.total) > 1 ? { n: Number(x.installment.n) || 1, total: Number(x.installment.total) } : null;
      if (!inst) inst = instOf(x.desc);
      return { date: /^\d{4}-\d{2}-\d{2}$/.test(x.date || '') ? x.date : null, desc: pretty(cleanDesc(x.desc)) || 'Lançamento', amount: cents(x.amount),
        sign: type === 'payment' ? 'payment' : type === 'credit' ? 'credit' : 'charge', fee: type === 'fee', inst,
        category: G.cats('expense').some((c) => c.id === x.category) ? x.category : null };
    }).filter((x) => x.amount > 0);
    const items = norm(r.items);
    const total = r.total != null && cents(r.total) > 0 ? cents(r.total) : null;
    const sumOf = (list) => G.sum(list.filter((x) => x.sign === 'charge'), (x) => x.amount) - G.sum(list.filter((x) => x.sign === 'credit'), (x) => x.amount);
    let explain = null, passes = 1;
    // a soma não chegou no total impresso: a IA relê procurando só o que faltou (até duas vezes)
    for (let i = 0; i < 2 && total != null && Math.abs(total - sumOf(items)) > 100; i++) {
      busyMsg('Conferindo a leitura…', `As linhas somam ${G.money(sumOf(items), { force: true })} e a fatura diz ${G.money(total, { force: true })}. Relendo para achar o que faltou.`);
      let r2;
      try { r2 = await G.geminiJSON(promptMissing(a, key, items, total, sumOf(items)), parts); } catch (e) { break; }
      passes++;
      if (r2.explain) explain = String(r2.explain);
      const more = norm(r2.items).filter((x) => x.sign !== 'payment');
      if (!more.length) break;
      items.push(...more.map((x) => ({ ...x, second: true })));
    }
    return { items, total, explain, passes, due: /^\d{4}-\d{2}-\d{2}$/.test(r.dueDate || '') ? r.dueDate : null, source: 'ai' };
  }

  async function readFile(file) {
    const buf = await file.arrayBuffer();
    let text = new TextDecoder('utf-8').decode(buf);
    if (text.includes('�')) text = new TextDecoder('windows-1252').decode(buf);
    return rowsToStatement(/<OFX>|OFXHEADER/i.test(text) ? G.parseOFX(text) : G.parseCSV(text));
  }
  function rowsToStatement(rows) {
    // fatura em OFX traz compra negativa; em CSV costuma vir positiva. Vale o sinal da maioria.
    const neg = rows.filter((r) => r.amount < 0).length >= rows.length / 2;
    const items = rows.map((r) => {
      const charge = neg ? r.amount < 0 : r.amount > 0;
      const pay = !charge && /pagamento|pgto|pagto|pag\.? fatura/i.test(G.norm(r.desc));
      return { date: r.date, desc: pretty(cleanDesc(r.desc)) || 'Lançamento', amount: Math.abs(r.amount), sign: charge ? 'charge' : pay ? 'payment' : 'credit',
        fee: /iof|anuidade|juros|encargo|multa|tarifa/i.test(G.norm(r.desc)), inst: instOf(r.desc), category: null };
    }).filter((x) => x.amount > 0);
    return { items, total: rows.total != null ? rows.total : null, due: null, source: 'file' };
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
          // entre iguais, fica o que a pessoa lançou à mão (nome e categoria dela); o importado sai
          const sc = sim(l.desc, c.t.desc) * 2 + (instMatch(l, c.t) ? 1 : 0) - Math.min(near(l, c.t), 60) / 30 + (['import', 'audit'].includes(c.t.source) ? 0 : 3);
          if (sc > bestScore) { bestScore = sc; best = c.t; }
        }
        if (!best) return;
        used.add(best.id); matchedLine.add(i);
        (kind === 'ok' ? ok : diff).push({ line: l, t: best, on: true });
      });
    };
    // 1º mesmo valor e algum sinal de que é a mesma compra; 2º mesmo valor, qualquer nome (o nome que a pessoa
    // deu raramente é o do banco); 3º valor diferente SÓ com prova forte — mesma parcela e nome parecido, ou mesmo
    // nome no mesmo dia. Com prova fraca, trocar o valor de uma compra pelo de OUTRA estragava a fatura.
    pass((l, t) => t.amount === l.amount && (sim(l.desc, t.desc) >= 0.34 || near(l, t) <= 3 || instMatch(l, t)), 'ok');
    pass((l, t) => t.amount === l.amount && near(l, t) <= 45, 'ok');
    pass((l, t) => t.amount !== l.amount && ((instMatch(l, t) && sim(l.desc, t.desc) >= 0.34) || (sim(l.desc, t.desc) >= 0.6 && near(l, t) <= 3)), 'diff');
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
    // o que sobrou dos dois lados e é a mesma parcela (ou o mesmo dia com nome parecido): é a mesma compra com
    // outro valor — troca o valor e mantém o lançamento da pessoa, em vez de apagar um e criar outro
    for (let i = missing.length - 1; i >= 0; i--) {
      const l = missing[i].line;
      const c = app.find((x) => !used.has(x.t.id) && x.sign === l.sign && ((l.inst && x.t.installment && l.inst.n === x.t.installment.n && l.inst.total === x.t.installment.total) || (near(l, x.t) <= 2 && sim(l.desc, x.t.desc) >= 0.34)));
      if (c) { used.add(c.t.id); diff.push({ line: l, t: c.t, on: true }); missing.splice(i, 1); }
    }
    // o resto do Grana não está no banco: o banco é a verdade, então a sugestão é apagar
    const extra = app.filter((c) => !used.has(c.t.id)).map((c) => ({ t: c.t, action: 'del' }));
    const payments = st.items.filter((x) => x.sign === 'payment');
    return { inv, ok, diff, wrong, missing, extra, payments };
  }

  // ---------- revisão ----------
  function review(a, key, askedKey, st) {
    const R = reconcile(a, key, st);
    const linesSum = G.sum(st.items.filter((x) => x.sign === 'charge'), (x) => x.amount) - G.sum(st.items.filter((x) => x.sign === 'credit'), (x) => x.amount);
    // o total impresso na fatura manda (a pessoa pode corrigir o número); se as linhas lidas não chegam nele,
    // a diferença entra como ajuste — a fatura do Grana nunca fica com outro total que o do banco
    let bankTotal = st.total != null ? st.total : linesSum;
    const setAdjust = () => { R.adjust = bankTotal !== linesSum ? { amount: bankTotal - linesSum, on: R.adjust ? R.adjust.on : true } : null; };
    R.adjust = null; setAdjust();
    const s = G.sheet(`<div class="add-head"><button class="icon-btn" data-close>${G.icon('x')}</button><h3 class="sheet-title" style="margin:0">Conferir fatura</h3><span style="width:40px"></span></div>
      <div class="sec-label">Qual fatura do ${G.esc(a.name)} é esta?</div>
      <div class="chips aud-keys">${[-1, 0, 1].map((i) => G.addMonths(key, i)).map((k) => `<button class="chip ${k === key ? 'on' : ''}" data-ak="${k}">${G.cap(G.monthAbbr(k))} · vence ${G.shortDate(G.invoiceDue(a, k))}</button>`).join('')}</div>
      ${key !== askedKey ? `<p class="muted small">Pelo vencimento impresso, é a de <b>${G.monthName(key)}</b> (você abriu ${G.monthName(askedKey)}). Se não for, toque na certa.</p>` : ''}
      <div class="info-box">${G.icon('check', 18)}<span><b>A fatura do banco é a referência.</b> Com as sugestões marcadas, a fatura do Grana fica com exatamente o total do banco. Dá para desfazer depois.</span></div>
      <div id="auSum"></div><div id="auList"></div>
      <div class="add-foot"><button class="btn primary big" id="auOk"></button></div>`, { wide: true, full: true });
    const el = s.el;
    G.$$('[data-ak]', el).forEach((b) => (b.onclick = () => { if (b.dataset.ak === key) return; s.close(); setTimeout(() => review(a, b.dataset.ak, askedKey, st), 220); }));
    const sgn = (l) => (l.sign === 'credit' ? -1 : 1);
    const appSigned = (t) => (t.type === 'income' ? -t.amount : t.amount);
    // o total do Grana depois do que está marcado: é a resposta para "vai fechar?"
    const after = () => {
      let v = R.inv.total;
      R.missing.forEach((m) => { if (m.on) v += sgn(m.line) * m.line.amount; });
      R.diff.forEach((d) => { if (d.on) v += sgn(d.line) * d.line.amount - appSigned(d.t); });
      R.wrong.forEach((w) => { if (w.on) v += appSigned(w.t); });
      R.extra.forEach((x) => { if (x.action !== 'keep') v -= appSigned(x.t); });
      if (R.adjust && R.adjust.on) v += R.adjust.amount;
      return v;
    };
    const count = () => R.missing.filter((m) => m.on).length + R.diff.filter((d) => d.on).length + R.wrong.filter((w) => w.on).length + R.extra.filter((x) => x.action !== 'keep').length + (R.adjust && R.adjust.on ? 1 : 0);
    const line = (l) => `${l.date ? G.shortDate(l.date) : ''}${l.inst ? ` · parcela ${l.inst.n}/${l.inst.total}` : ''}`;

    const paintSum = () => {
      const now = R.inv.total, fut = after(), gap = bankTotal - now, gapAfter = bankTotal - fut;
      el.querySelector('#auSum').innerHTML = `<div class="card aud-sum">
        <label class="aud-total"><small>Total da fatura no banco</small><span>R$ <input id="auTotal" inputmode="decimal" value="${(bankTotal / 100).toFixed(2).replace('.', ',')}"></span></label>
        <div><small>No Grana hoje</small><b>${G.money(now)}</b></div>
        <div class="aud-gap ${gap ? 'bad' : 'good'}"><small>Diferença</small><b>${gap ? G.money(gap, { force: true }) : 'nenhuma'}</b></div>
        ${count() ? `<div class="aud-after ${gapAfter ? 'bad' : 'good'}">${G.icon(gapAfter ? 'alert' : 'check', 16)}<span>Com os ajustes marcados: <b>${G.money(fut)}</b>${gapAfter ? ` — ainda faltam ${G.money(Math.abs(gapAfter), { force: true })} para bater` : ' — bate com o banco'}</span></div>` : ''}
        <div class="aud-counts"><span class="pill ok">${R.ok.length} conferem</span>${R.missing.length ? `<span class="pill late">${R.missing.length} faltam</span>` : ''}${R.diff.length ? `<span class="pill due">${R.diff.length} com valor diferente</span>` : ''}${R.wrong.length ? `<span class="pill due">${R.wrong.length} em outra fatura</span>` : ''}${R.extra.length ? `<span class="pill">${R.extra.length} só no Grana</span>` : ''}</div>
        <p class="muted small aud-read">${st.items.filter((x) => x.sign !== 'payment').length} linhas lidas somam <b>${G.money(linesSum, { force: true })}</b>${st.passes > 1 ? ` (a IA releu a fatura ${st.passes - 1}x procurando o que faltava)` : ''}.
          ${st.total == null ? 'O arquivo não traz o total: <b>digite acima o total impresso na fatura</b> para o Grana fechar com ele.' : bankTotal === linesSum ? 'Batem com o total da fatura.' : `Faltam ${G.money(Math.abs(bankTotal - linesSum), { force: true })} para o total — veja "Diferença de total" abaixo.`}
          ${st.explain ? `<br>${G.icon('sparkles', 12)} A IA diz: ${G.esc(st.explain)}` : ''}</p></div>`;
      const ti = el.querySelector('#auTotal');
      ti.onchange = () => { const v = Math.abs(G.parseMoney(ti.value)); if (!v) return; bankTotal = v; setAdjust(); paintSum(); paintList(); };
      const n = count(), b = el.querySelector('#auOk');
      b.textContent = n ? `Aplicar ${n} ajuste${n > 1 ? 's' : ''}${gapAfter ? ' (não vai bater)' : ''}` : 'Concluir conferência';
      b.classList.toggle('warn-btn', !!gapAfter);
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
      if (R.extra.length) h += `<div class="sec-label">Só no Grana (${R.extra.length})</div><p class="muted small">Estão lançados nesta fatura e não aparecem na do banco — lançamento repetido, pagamento importado como crédito ou compra que o banco jogou para a próxima fatura. Como a fatura do banco é a referência, a sugestão é apagar; troque para Próxima ou Manter se souber que é outro caso.</p>
        <div class="card flush">${R.extra.map((x, i) => `<div class="item-row aud-extra">${G.catBadge(G.cat(x.t.categoryId), 32)}
          <div class="item-main"><span class="tx-title">${G.esc(x.t.desc || G.cat(x.t.categoryId).name)}</span><small>${G.shortDate(x.t.date)} · ${G.money(x.t.amount, { force: true })}${x.t.type === 'income' ? ' · crédito' : ''}</small>
          <div class="seg">${[['keep', 'Manter'], ['move', 'Próxima'], ['del', 'Apagar']].map(([v, lb]) => `<button data-xi="${i}" data-v="${v}" class="${x.action === v ? 'on' : ''}">${lb}</button>`).join('')}</div></div></div>`).join('')}</div>`;
      if (R.adjust) h += `<div class="sec-label">Diferença de total</div><p class="muted small">O total da fatura (${G.money(bankTotal, { force: true })}) é diferente da soma das linhas lidas (${G.money(linesSum, { force: true })}). Pode ser uma linha que a leitura não pegou, saldo anterior não pago ou juros. Para o Grana bater com o banco, a diferença entra como um lançamento de ajuste — depois, se achar na fatura o que é, edite o nome e a categoria dele.</p>
        <div class="card flush"><div class="item-row ${R.adjust.on ? '' : 'off'}"><input type="checkbox" data-adj ${R.adjust.on ? 'checked' : ''}>${G.catBadge(G.cat(R.adjust.amount > 0 ? 'tarifas' : 'reembolso'), 32)}
          <div class="item-main"><span class="tx-title">Ajuste para o total da fatura</span><small>${R.adjust.amount > 0 ? 'despesa' : 'crédito'} · confira na fatura do que se trata</small></div>
          <b class="${R.adjust.amount > 0 ? 'neg' : 'pos'}">${G.money(Math.abs(R.adjust.amount), { force: true })}</b></div></div>`;
      if (R.ok.length) h += `<details class="aud-ok"><summary>${G.icon('check', 16)} ${R.ok.length} lançamento${R.ok.length > 1 ? 's' : ''} conferem com o banco</summary>
        <div class="card flush">${R.ok.map((o) => `<div class="item-row">${G.catBadge(G.cat(o.t.categoryId), 28)}<div class="item-main"><span class="tx-title">${G.esc(G.baseName(o.t))}${o.t.installment ? ` (${o.t.installment.n}/${o.t.installment.total})` : ''}</span><small>banco: ${G.esc(o.line.desc)}</small></div><b>${G.money(o.t.amount, { force: true })}</b></div>`).join('')}</div></details>`;
      if (R.payments.length) h += `<div class="sec-label">Ignorados: pagamento da fatura anterior (${R.payments.length})</div><p class="muted small">Não entram na conta das compras. Se algum NÃO for pagamento (é um estorno ou crédito desta fatura), toque em "é crédito".</p>
        <div class="card flush">${R.payments.map((p) => `<div class="item-row">${G.icon('info', 18)}<div class="item-main"><span class="tx-title">${G.esc(p.desc)}</span><small>${p.date ? G.shortDate(p.date) : ''}</small></div>
          <b>${G.money(p.amount, { force: true })}</b><button class="btn sm ghost" data-payfix="${st.items.indexOf(p)}">é crédito</button></div>`).join('')}</div>`;
      if (!R.missing.length && !R.diff.length && !R.wrong.length && !R.extra.length) h += `<div class="card"><div class="empty small">${G.icon('check', 30)}<p>Tudo confere: cada lançamento do banco está no Grana, com o mesmo valor.</p></div></div>`;
      box.innerHTML = h;
      const re = () => { paintList(); paintSum(); };
      G.$$('[data-mi]', box).forEach((c) => (c.onchange = () => { R.missing[c.dataset.mi].on = c.checked; re(); }));
      G.$$('[data-mr]', box).forEach((c) => (c.onchange = () => { R.missing[c.dataset.mr].rest = c.checked; }));
      G.$$('[data-di]', box).forEach((c) => (c.onchange = () => { R.diff[c.dataset.di].on = c.checked; re(); }));
      G.$$('[data-wi]', box).forEach((c) => (c.onchange = () => { R.wrong[c.dataset.wi].on = c.checked; re(); }));
      G.$$('[data-xi]', box).forEach((b) => (b.onclick = () => { R.extra[b.dataset.xi].action = b.dataset.v; re(); }));
      const ad = box.querySelector('[data-adj]'); if (ad) ad.onchange = () => { R.adjust.on = ad.checked; re(); };
      G.$$('[data-payfix]', box).forEach((b) => (b.onclick = () => { st.items[b.dataset.payfix].sign = 'credit'; if (st.total == null) st.total = bankTotal; s.close(); setTimeout(() => review(a, key, askedKey, st), 220); }));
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
      // como o cartão estava: a conferência mexe em parcelas de outras faturas também, então guarda o cartão inteiro
      const before = G.state.tx.filter((t) => t.accountId === a.id).map((t) => JSON.parse(JSON.stringify(t)));
      const at = Date.now();
      apply(a, key, R);
      a.audited = a.audited || {};
      a.audited[key] = { at: G.today(), bank: bankTotal, undo: { at, before } };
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
    // importado que o banco confirmou deixa de ser "da importação": apagar o lote depois não desmancha a fatura conferida
    for (const x of R.ok.concat(R.diff)) if (x.t.source === 'import') { x.t.source = 'audit'; delete x.t.importBatch; }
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
    if (R.adjust && R.adjust.on) {
      const v = R.adjust.amount;
      G.addTx({ type: v > 0 ? 'expense' : 'income', amount: Math.abs(v), date: G.invoiceClosing(a, key), desc: 'Ajuste para o total da fatura do banco', categoryId: v > 0 ? 'tarifas' : 'reembolso', accountId: a.id, invoice: key, source: 'audit' });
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

  // desfazer: o cartão volta a como estava antes da conferência. O que foi lançado nele DEPOIS fica.
  G.undoAudit = async (accId, key) => {
    const a = G.acc(accId), rec = ((a.audited || {})[key] || {}).undo;
    if (!rec) return;
    if (!(await G.confirm('Desfazer a conferência?', `A fatura de ${G.monthName(key)} e as parcelas que a conferência mexeu voltam a como estavam antes dela. Lançamentos feitos depois continuam.`, { ok: 'Desfazer' }))) return;
    G.snapshot();
    const later = G.state.tx.filter((t) => t.accountId === accId && (t.createdAt || 0) > rec.at && t.source !== 'audit');
    G.state.tx = G.state.tx.filter((t) => t.accountId !== accId).concat(rec.before, later);
    delete a.audited[key];
    G.save(); G.render(); G.toast('Conferência desfeita', { undo: true });
  };

  // para testes e para a tela: a comparação sozinha, sem tela
  G.auditReconcile = (accId, key, st) => reconcile(G.acc(accId), key, st);
})(window.G);
