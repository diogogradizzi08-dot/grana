/* Telas principais: Início, Lançamentos e Análises. */
(function (G) {
  G.view = { month: null, listFilter: null, listType: 'all', q: '' };
  const curMonth = () => G.view.month || G.monthKey(G.today());

  // ======================= INÍCIO =======================
  G.screens.home = (root) => {
    const key = G.monthKey(G.today());
    const tot = G.monthTotals(key);
    const balance = G.totalBalance();
    const fdays = G.state.settings.forecastDays || 30;
    const fc = G.forecast(fdays);
    const leaks = G.leaks(key);
    const cats = G.byCategory(G.txInMonth(key), 'expense');
    const budget = G.budgetStatus(key);
    const cards = G.activeAccounts().filter((a) => a.type === 'credit');
    const toPay = cards.length ? G.cardsToPay() : 0;
    // só o que já aconteceu: parcela e lançamento de data futura moram nos "Próximos 30 dias"
    const recent = G.state.tx.filter((t) => t.date <= G.today()).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt).slice(0, 6);
    const hour = new Date().getHours();
    const hello = (hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite') + (G.state.settings.name ? ', ' + G.state.settings.name : '');
    const ratio = tot.income ? Math.min(1, tot.expense / tot.income) : (tot.expense ? 1 : 0);

    root.innerHTML = `
      <header class="topbar"><div><small class="muted">${G.cap(G.WD[new Date().getDay()])}, ${new Date().getDate()} de ${G.MONTHS[new Date().getMonth()]}</small><h1>${G.esc(hello)}</h1></div>
        <div class="topbar-act"><button class="icon-btn" id="eye" title="Esconder valores">${G.icon(G.state.settings.hideValues ? 'eyeOff' : 'eye')}</button></div></header>
      <div class="home-grid">
        ${G.accountsStrip()}

        <section class="hero card">
          <div class="hero-top"><span>Disponível para despesas</span>${G.icon('wallet', 18)}</div>
          <div class="hero-value">${G.money(balance)}</div>
          <div class="hero-sub">${fc.items.length ? `Daqui a ${fdays} dias: <b>${G.money(fc.end)}</b>` : 'Contas do dia a dia e dinheiro — sem cartão e sem investimentos'}</div>
          ${cards.length && toPay ? `<div class="hero-cards">${G.icon('card', 14)}<span>Cartões a pagar <b>${G.money(toPay)}</b></span><span>livre de verdade <b>${G.money(balance - toPay)}</b></span></div>` : ''}
          <div class="hero-split">
            <div><small>${G.icon('arrowUp', 14)} Receitas em ${G.monthName(key, false)}</small><b>${G.money(tot.income)}</b></div>
            <div><small>${G.icon('arrowDown', 14)} Despesas</small><b>${G.money(tot.expense)}</b></div>
          </div>
          <div class="hero-bar"><i style="width:${ratio * 100}%"></i></div>
          <small class="hero-note">${tot.income ? (tot.expense <= tot.income ? `Gastou ${G.pct(ratio)} do que entrou — sobram ${G.money(tot.net)}` : `Gastou ${G.money(-tot.net)} a mais do que entrou`) : 'Lance suas receitas para ver quanto sobra'}</small>
        </section>

        <section class="quick">
          <button data-q="expense"><span class="q-ic exp">${G.icon('minus')}</span>Despesa</button>
          <button data-q="income"><span class="q-ic inc">${G.icon('plus')}</span>Receita</button>
          <button data-q="scan"><span class="q-ic ai">${G.icon('scan')}</span>Ler nota</button>
          <button data-q="transfer"><span class="q-ic tr">${G.icon('swap')}</span>Transferir</button>
        </section>

        ${G.coverageCard(fc)}

        ${G.forecastCard(fc)}

        ${G.patrimonyCard()}

        ${leaks.length ? `<section class="card alerts">
          <div class="card-head"><h2>${G.icon('drop', 18)} Atenção ao seu dinheiro</h2><a href="#insights" class="link">Ver análise</a></div>
          ${leaks.slice(0, 3).map((l, i) => `<button class="alert-row lvl-${l.level}" data-leak="${i}"><span class="alert-ic">${G.icon(l.icon, 18)}</span>
            <span class="alert-txt"><b>${G.esc(l.title)}</b><small>${l.text}</small></span><span class="alert-val">${G.money(l.value)}</span></button>`).join('')}
        </section>` : ''}

        <section class="card">
          <div class="card-head"><h2>Para onde foi o dinheiro</h2><a href="#insights" class="link">Detalhes</a></div>
          ${cats.length ? `<div class="mini-donut">${G.donut(cats.slice(0, 6).map((c) => ({ value: c.amount, color: G.cat(c.categoryId).color, label: G.cat(c.categoryId).name })).concat(cats.length > 6 ? [{ value: G.sum(cats.slice(6), (c) => c.amount), color: '#94A3B8', label: 'Outras' }] : []), { size: 150, thickness: 20, center: G.moneyShort(tot.expense), sub: 'no mês' })}
            ${G.hbars(cats.slice(0, 5).map((c) => ({ label: G.cat(c.categoryId).name, icon: G.cat(c.categoryId).icon, value: c.amount, color: G.cat(c.categoryId).color, onclick: 'cat:' + c.categoryId })))}</div>`
            : `<div class="empty small">${G.icon('pie', 30)}<p>Seus gastos do mês aparecem aqui, separados por categoria.</p></div>`}
        </section>

        ${budget.rows.length ? `<section class="card">
          <div class="card-head"><h2>${G.icon('target', 18)} Orçamento do mês</h2><a href="#budgets" class="link">Ajustar</a></div>
          <div class="budget-total"><span>${G.money(budget.spent)} de ${G.money(budget.limit)}</span><small class="muted">${G.pct(budget.expected)} do mês já passou</small></div>
          ${G.progress(budget.spent / budget.limit, budget.spent > budget.limit ? 'over' : budget.spent / budget.limit > budget.expected + 0.1 ? 'fast' : '')}
          ${budget.rows.slice(0, 4).map((r) => `<div class="budget-row"><span>${G.cat(r.categoryId).icon} ${G.esc(G.cat(r.categoryId).name)}</span><small class="${r.state}">${r.state === 'over' ? 'estourou' : r.state === 'fast' ? 'rápido demais' : 'no ritmo'}</small><b>${G.pct(r.ratio)}</b></div>${G.progress(r.ratio, r.state)}`).join('')}
        </section>` : ''}

        ${cards.length ? `<section class="card">
          <div class="card-head"><h2>${G.icon('card', 18)} Cartões</h2><a href="#accounts" class="link">Faturas</a></div>
          ${G.dupBanner()}
          <div class="ccv-row ${cards.length > 1 ? 'many' : ''}">${cards.map((a) => G.cardVisual(a)).join('')}</div>
        </section>` : ''}

        <section class="card recent">
          <div class="card-head"><h2>Últimos lançamentos</h2><a href="#tx" class="link">Ver todos</a></div>
          ${recent.length ? `<div class="flush-list">${recent.map(G.txRow).join('')}</div>` : `<div class="empty small">${G.icon('plus', 30)}<p>Toque em <b>Despesa</b> ou <b>Ler nota</b> para começar.</p></div>`}
        </section>
      </div>`;

    root.querySelector('#eye').onclick = () => { G.state.settings.hideValues = !G.state.settings.hideValues; G.save(); G.render(); };
    G.$$('[data-q]', root).forEach((b) => (b.onclick = () => (b.dataset.q === 'scan' ? G.openScan() : G.openAdd({ type: b.dataset.q }))));
    G.bindForecast(root, fc);
    G.$$('.pat-row', root).forEach((b) => (b.onclick = () => G.accountDetail(b.dataset.acc)));
    G.$$('[data-ha]', root).forEach((b) => (b.onclick = () => G.accountActions(b.dataset.ha)));
    const ha = root.querySelector('#haNew'); if (ha) ha.onclick = () => G.editAccount(null);
    G.$$('[data-leak]', root).forEach((b) => (b.onclick = () => G.openLeak(leaks[b.dataset.leak], key)));
    G.$$('[data-act^="cat:"]', root).forEach((b) => (b.onclick = () => G.openList({ categoryId: b.dataset.act.slice(4) }, key)));
    G.$$('[data-card]', root).forEach((b) => (b.onclick = () => G.openInvoice(b.dataset.card, G.focusInvoiceKey(G.acc(b.dataset.card)))));
    G.bindDupBanner(root);
    G.bindTxRows(root);
  };

  // ======================= FLUXO DE CAIXA (próximos dias) =======================
  const PERIODS = [7, 15, 30, 60, 90];
  // a situação vem escrita na linha; o botão é só a AÇÃO (Pagar/Receber), nunca um status
  const KIND_LABEL = { scheduled: 'agendado', invoice: 'fatura fechada · a pagar', 'invoice-open': 'fatura aberta — ainda pode subir' };
  const kindLabel = (x) => {
    const st = x.value > 0 ? 'a receber' : 'a pagar';
    if (x.kind === 'late') return `<b class="neg">atrasado</b> · venceu ${G.shortDate(x.origDate)}`;
    const when = G.shortDate(x.date);
    if (x.kind === 'pending') return `<b>${st}</b> · ${when}`;
    if (x.kind === 'recurring') return `<b>${st}</b> · ${when} · fixa`;
    return `${when} · ${KIND_LABEL[x.kind] || st}`;
  };
  G.forecastCard = (fc, { full = false } = {}) => {
    const late = fc.items.filter((x) => x.kind === 'late');
    const list = full ? fc.items : fc.items.slice(0, 6);
    const neg = fc.min.value < 0;
    return `<section class="card forecast ${full ? 'flat' : ''}">
      <div class="card-head"><h2>${G.icon('calendar', 18)} Próximos ${fc.days} dias</h2>${late.length ? `<span class="badge">${late.length}</span>` : ''}</div>
      <div class="chips period">${PERIODS.map((d) => `<button class="chip ${d === fc.days ? 'on' : ''}" data-fd="${d}">${d} dias</button>`).join('')}</div>
      <div class="fc-flow">
        <div><small>Hoje</small><b>${G.money(fc.start)}</b></div>
        <div><small>Vai entrar</small><b class="pos">+${G.money(fc.income, { abs: true })}</b></div>
        <div><small>Vai sair</small><b class="neg">−${G.money(fc.expense, { abs: true })}</b></div>
        <div><small>Em ${G.shortDate(G.addDays(G.today(), fc.days))}</small><b class="${fc.end < 0 ? 'neg' : ''}">${G.money(fc.end)}</b></div>
      </div>
      ${fc.items.length ? G.balanceLine(fc.series, { width: full ? Math.min(G.chartWidth(), 900) : G.chartWidth(window.innerWidth >= 760) }) : ''}
      ${neg ? `<div class="warn-box">${G.icon('alert', 18)}<span>O saldo fica negativo em <b>${G.shortDate(fc.min.date)}</b> (chega a ${G.money(fc.min.value)}). Antecipe uma receita, adie um pagamento ou separe dinheiro antes dessa data.</span></div>` : ''}
      ${fc.items.length ? `<div class="fc-list">${list.map((x, i) => `<div class="fc-row ${x.kind}" data-fcrow="${fc.items.indexOf(x)}">
        ${x.account ? G.accBadge(x.account, 34) : G.catBadge(x.type === 'transfer' ? { icon: '⇄', color: '#2F6FE4' } : G.cat(x.categoryId), 34)}
        <div class="tx-main"><div class="tx-title">${G.esc(x.desc)}</div><div class="tx-sub">${kindLabel(x)}</div></div>
        <div class="fc-right"><b class="${x.value > 0 ? 'pos' : ''}">${x.value > 0 ? '+' : '−'}${G.money(x.value, { abs: true })}</b>
        ${x.kind === 'scheduled' ? '' : `<button class="btn sm ${x.kind === 'late' ? 'primary' : 'ghost'}" data-fc="${fc.items.indexOf(x)}">${x.value > 0 ? 'Receber' : 'Pagar'}</button>`}</div></div>`).join('')}</div>
        ${!full && fc.items.length > list.length ? `<button class="more-toggle" id="fcAll">Ver os ${fc.items.length} lançamentos previstos ${G.icon('right', 16)}</button>` : ''}`
      : `<div class="empty small">${G.icon('calendar', 28)}<p>Nada previsto. Cadastre contas fixas, lance boletos com vencimento ou marque despesas como "a pagar" para ver o seu fluxo de caixa.</p></div>`}
    </section>`;
  };
  // ---------- as contas, uma a uma, antes de tudo ----------
  // o saldo de cada conta e a fatura de cada cartão à vista; tocar abre os lançamentos daquela conta
  const accLine = (a) => {
    if (a.type === 'credit') {
      const k = G.focusInvoiceKey(a), inv = G.invoice(a.id, k);
      const used = -Math.min(0, G.accountBalance(a.id));
      return { value: inv.status === 'paid' ? inv.total : inv.left || inv.total, neg: false,
        sub: `fatura ${G.monthName(k, false)} · ${inv.label}`, sub2: a.limit ? `${G.money(Math.max(0, a.limit - used))} livre` : '', late: inv.status === 'late' };
    }
    const b = G.accountBalance(a.id, G.today());
    return { value: b, neg: b < 0, sub: G.isInvest(a) ? 'investimento' : G.ACCOUNT_TYPES[a.type].label, sub2: '' };
  };
  G.accountsStrip = () => {
    const accs = G.activeAccounts();
    if (!accs.length) return `<section class="card home-accs"><div class="card-head"><h2>${G.icon('wallet', 18)} Minhas contas</h2></div>
      <button class="ha-tile ha-add" id="haNew">${G.icon('plus', 20)} Cadastrar conta ou cartão</button></section>`;
    const groups = [['Dia a dia', accs.filter((a) => a.type !== 'credit' && G.isLiquid(a))], ['Cartões', accs.filter((a) => a.type === 'credit')], ['Investimentos e reserva', accs.filter((a) => a.type !== 'credit' && G.isInvest(a))]].filter((g) => g[1].length);
    const tile = (a) => { const l = accLine(a); return `<button class="ha-tile ${l.late ? 'late' : ''}" data-ha="${a.id}" style="--c:${a.color}">
        <span class="ha-top">${G.accBadge(a, 26)}<span class="ha-name">${G.esc(a.name)}</span></span>
        <b class="ha-val ${l.neg ? 'neg' : ''}">${G.money(l.value)}</b>
        <small class="ha-sub">${G.esc(l.sub)}${l.sub2 ? `<br>${l.sub2}` : ''}</small></button>`; };
    return `<section class="card home-accs">
      <div class="card-head"><h2>${G.icon('wallet', 18)} Minhas contas</h2><a href="#accounts" class="link">Gerenciar</a></div>
      <div class="ha-grid">${groups.map(([, list]) => list.map(tile).join('')).join('')}</div>
      <small class="ha-hint">${G.icon('info', 13)} Toque numa conta para lançar nela</small>
    </section>`;
  };
  // o que dá para fazer numa conta: lançar já com a conta escolhida, ver o que entrou e saiu
  G.accountActions = (id) => {
    const a = G.acc(id), credit = a.type === 'credit', l = accLine(a);
    const recent = G.state.tx.filter((t) => (t.accountId === id || t.toAccountId === id) && t.date <= G.today())
      .sort((x, y) => y.date.localeCompare(x.date) || y.createdAt - x.createdAt).slice(0, 4);
    const acts = credit
      ? [['expense', 'minus', 'exp', 'Nova compra'], ['invoice', 'card', 'tr', 'Ver fatura'], ['scan', 'scan', 'ai', 'Ler nota']]
      : [['expense', 'minus', 'exp', 'Despesa'], ['income', 'plus', 'inc', 'Receita'], ['transfer', 'swap', 'tr', G.isInvest(a) ? 'Aporte ou resgate' : 'Transferir'], ['scan', 'scan', 'ai', 'Ler nota']];
    const s = G.sheet(`<div class="aa-head" style="--c:${a.color}">${G.accBadge(a, 46)}<span class="aa-name">${G.esc(a.name)}<small>${G.esc(l.sub)}${l.sub2 ? ' · ' + l.sub2 : ''}</small></span>
        <b class="${l.neg ? 'neg' : ''}">${G.money(l.value)}</b></div>
      <div class="sec-label">Lançar ${credit ? 'neste cartão' : 'nesta conta'}</div>
      <div class="quick aa-quick ${acts.length === 3 ? 'three' : ''}">${acts.map(([k, ic, cls, label]) => `<button data-aa="${k}"><span class="q-ic ${cls}">${G.icon(ic)}</span>${label}</button>`).join('')}</div>
      <div class="sec-label row-label"><span>Últimas movimentações</span><button class="link" id="aaAll">Ver todas ${G.icon('right', 14)}</button></div>
      <div class="card flush flush-list">${recent.map(G.txRow).join('') || '<div class="empty small">Nada lançado ainda nesta conta.</div>'}</div>
      ${credit ? '' : `<div class="row-btns aa-more"><button class="btn ghost" id="aaAdj">${G.icon('edit', 16)} Corrigir saldo</button><button class="btn ghost" id="aaImp">${G.icon('upload', 16)} Importar extrato</button></div>`}`, { wide: true });
    const el = s.el, go = (fn) => { s.close(); setTimeout(fn, 220); };
    G.$$('[data-aa]', el).forEach((b) => (b.onclick = () => {
      const k = b.dataset.aa;
      if (k === 'invoice') return go(() => G.openInvoice(id, G.focusInvoiceKey(a)));
      if (k === 'scan') { G.state.settings.lastAccount = id; G.save(); return go(() => G.openScan()); }
      go(() => G.openAdd({ type: k, preset: { accountId: id } }));
    }));
    el.querySelector('#aaAll').onclick = () => go(() => (credit ? G.openInvoice(id, G.focusInvoiceKey(a)) : G.accountDetail(id)));
    const adj = el.querySelector('#aaAdj'); if (adj) adj.onclick = () => go(() => G.adjustBalance(a));
    const imp = el.querySelector('#aaImp'); if (imp) imp.onclick = () => { G.view.importAcc = id; s.close(); G.go('import'); };
    G.bindTxRows(el);
  };

  // "Dá para pagar?": o disponível de hoje contra tudo o que vence no período
  G.coverageCard = (fc) => {
    if (!fc.expense) return '';
    const after = fc.start - fc.expense, withIn = after + fc.income, inv = G.investedBalance();
    const short = after < 0;
    return `<section class="card coverage ${short ? 'short' : ''}">
      <div class="card-head"><h2>${G.icon('check', 18)} Dá para pagar?</h2><span class="muted small">próximos ${fc.days} dias</span></div>
      <div class="cov-eq">
        <div><span>Disponível hoje</span><b>${G.money(fc.start)}</b></div>
        <div><span>A pagar no período</span><b class="neg">−${G.money(fc.expense, { abs: true })}</b></div>
        <div class="cov-res"><span>Depois de pagar</span><b class="${short ? 'neg' : 'pos'}">${G.money(after)}</b></div>
      </div>
      ${short ? `<div class="warn-box cov-alert">${G.icon('alert', 18)}<span>Faltam <b>${G.money(-after, { abs: true })}</b> para quitar tudo só com o dinheiro do dia a dia.${fc.income ? ` Contando as receitas previstas (+${G.money(fc.income, { abs: true })}), ${withIn < 0 ? `ainda faltam <b>${G.money(-withIn, { abs: true })}</b>` : `sobram <b>${G.money(withIn)}</b>`}.` : ''}${inv > 0 ? ` Seus investimentos (${G.money(inv)}) não entram nessa conta — se precisar usar, faça um resgate.` : ''}</span></div>`
        : `<p class="muted small cov-note">${fc.income ? `Com as receitas previstas (+${G.money(fc.income, { abs: true })}) você fecha o período com ${G.money(withIn)}.` : 'Dá para quitar tudo com o dinheiro do dia a dia.'}${inv > 0 ? ' Investimentos não entram nessa conta.' : ''}</p>`}
    </section>`;
  };

  // patrimônio: o investido em destaque, o total como informação secundária
  G.patrimonyCard = () => {
    const inv = G.investAccounts();
    if (!inv.length) return '';
    const total = G.investedBalance(), liquid = G.liquidBalance();
    return `<section class="card patrimony">
      <div class="card-head"><h2>${G.icon('trend', 18)} Patrimônio investido</h2><a href="#accounts" class="link">Contas</a></div>
      <div class="pat-total">${G.money(total)}</div>
      <div class="pat-list">${inv.map((a) => { const b = G.accountBalance(a.id, G.today()); return `<button class="pat-row" data-acc="${a.id}">${G.accBadge(a, 30)}<span>${G.esc(a.name)}</span><b>${G.money(b)}</b>
        <i style="width:${total > 0 ? Math.max(2, (Math.max(0, b) / total) * 100) : 0}%;--c:${a.color}"></i></button>`; }).join('')}</div>
      <div class="pat-net"><span>Patrimônio total <small>(disponível + investido)</small></span><b>${G.money(liquid + total)}</b></div>
    </section>`;
  };

  G.bindForecast = (root, fc, sheet = null) => {
    G.$$('[data-fd]', root).forEach((b) => (b.onclick = () => {
      G.state.settings.forecastDays = Number(b.dataset.fd); G.save();
      if (sheet) { sheet.close(); G.render(); G.openForecast(); } else G.render();
    }));
    // tocar na linha abre para editar/apagar; o botão Pagar/Receber registra o pagamento
    G.$$('[data-fcrow]', root).forEach((row) => (row.onclick = (e) => {
      if (e.target.closest('[data-fc]')) return;
      const x = fc.items[row.dataset.fcrow];
      if (sheet) sheet.close();
      if (x.tx) G.openTx(x.tx.id);
      else if (x.rec) G.editRecurring(G.state.recurring.find((r) => r.id === x.rec.id) || x.rec);
      else if (x.invoiceKey) G.openInvoice(x.account.id, x.invoiceKey);
    }));
    G.$$('[data-fc]', root).forEach((b) => (b.onclick = () => {
      const x = fc.items[b.dataset.fc];
      if (sheet) sheet.close();
      if (x.tx) G.openAdd({ edit: x.tx });
      else if (x.rec) G.confirmRecurringFlow({ r: x.rec, date: x.origDate });
      else if (x.invoiceKey) G.openInvoice(x.account.id, x.invoiceKey);
    }));
    const all = root.querySelector('#fcAll');
    if (all) all.onclick = () => G.openForecast();
  };
  G.openForecast = () => {
    const fc = G.forecast(G.state.settings.forecastDays || 30);
    const s = G.sheet(`<div class="add-head"><button class="icon-btn" data-close>${G.icon('x')}</button><h3 class="sheet-title" style="margin:0">Fluxo de caixa</h3><span style="width:40px"></span></div>${G.forecastCard(fc, { full: true })}`, { wide: true });
    G.bindForecast(s.el, fc, s);
  };

  // confirmar conta fixa: valor pode ter mudado (a conta de luz nunca vem igual)
  G.confirmRecurringFlow = (p) => {
    const inc = p.r.type === 'income', today = G.today();
    const s = G.sheet(`<h3 class="sheet-title">${inc ? 'Registrar recebimento' : 'Registrar pagamento'} · ${G.esc(p.r.desc)}</h3><p class="muted">Vencimento ${G.dateLabel(p.date).toLowerCase()} · ${G.esc(G.cat(p.r.categoryId).name)}</p>
      <div class="two"><label class="field"><span>Valor ${inc ? 'recebido' : 'pago'}</span><input id="rv" inputmode="decimal" value="${(p.r.amount / 100).toFixed(2).replace('.', ',')}"></label>
      <label class="field"><span>${inc ? 'Recebido em' : 'Pago em'}</span><input id="rd" type="date" value="${p.date < today ? p.date : today}" max="${today}"></label></div>
      <label class="check"><input type="checkbox" id="rvAll"> Usar este valor nos próximos meses</label>
      <div class="row-btns"><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="rvOk">${inc ? 'Marcar como recebido' : 'Marcar como pago'}</button></div>`);
    s.el.querySelector('#rvOk').onclick = () => {
      const v = G.parseMoney(s.el.querySelector('#rv').value);
      if (!v) return;
      if (s.el.querySelector('#rvAll').checked) p.r.amount = v;
      const paid = s.el.querySelector('#rd').value || today;
      G.confirmRecurring(p.r, p.date, v, paid); G.save(); G.render(); s.close(); G.toast(paid < p.date ? `Pago antecipado em ${G.shortDate(paid)}` : 'Confirmado');
    };
  };

  // um alerta leva aos lançamentos que o causaram
  G.openLeak = (l, key) => {
    if (l.filter) G.openList(l.filter, key, l.title);
    else G.go('insights');
  };
  G.openList = (filter, key, label = null) => {
    G.view.listFilter = filter ? { ...filter, label: label || (filter.categoryId ? G.cat(filter.categoryId).name : filter.accountId ? G.acc(filter.accountId).name : 'Filtro') } : null;
    G.view.month = key || G.view.month;
    G.go('tx');
  };

  // ======================= LANÇAMENTOS =======================
  G.screens.tx = (root) => {
    const key = curMonth();
    const f = G.view.listFilter;
    let list = G.view.q ? G.state.tx.slice() : G.txInMonth(key);
    if (G.view.listType !== 'all') list = list.filter((t) => t.type === G.view.listType);
    list = G.applyFilter(list, { ...(f || {}), q: G.view.q });
    const tot = G.totals(list);
    root.innerHTML = `
      <header class="topbar"><h1>Lançamentos</h1><div class="topbar-act" id="ms"></div></header>
      <div class="search"><span>${G.icon('search', 18)}</span><input id="q" placeholder="Buscar por descrição, item, categoria ou valor" value="${G.esc(G.view.q)}">${G.view.q ? `<button class="icon-btn sm" id="qx">${G.icon('x', 16)}</button>` : ''}</div>
      <div class="chips scroll">
        ${[['all', 'Tudo'], ['expense', 'Despesas'], ['income', 'Receitas'], ['transfer', 'Transferências']].map(([k, l]) => `<button class="chip ${G.view.listType === k ? 'on' : ''}" data-lt="${k}">${l}</button>`).join('')}
        <button class="chip" id="fCat">${G.icon('tag', 15)} Categoria</button><button class="chip" id="fAcc">${G.icon('wallet', 15)} Conta</button>
      </div>
      ${f ? `<div class="filter-on">${G.icon('filter', 15)} ${G.esc(f.label)} <button id="fx">${G.icon('x', 14)} limpar</button></div>` : ''}
      <div class="sum-strip">
        <div><small>Entradas</small><b class="pos">${G.money(tot.income)}</b></div>
        <div><small>Saídas</small><b class="neg">${G.money(tot.expense)}</b></div>
        <div><small>Resultado</small><b class="${tot.net >= 0 ? 'pos' : 'neg'}">${G.money(tot.net, { sign: true })}</b></div>
      </div>
      ${G.view.q ? `<p class="muted small">Buscando em todos os meses — ${list.length} resultado(s).</p>` : ''}
      <div id="list">${G.txList(list, { empty: G.view.q || f ? 'Nada encontrado com esse filtro.' : `Nenhum lançamento em ${G.monthName(key)}.` })}</div>
      <p class="hint">${G.icon('info', 14)} Toque para editar · deslize para a esquerda para apagar</p>`;
    if (!G.view.q) root.querySelector('#ms').appendChild(G.monthSwitch(key, (k) => { G.view.month = k; G.render(); }));
    const q = root.querySelector('#q');
    q.oninput = G.debounce(() => { G.view.q = q.value; G.render(); const n = G.$('#q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 350);
    const qx = root.querySelector('#qx'); if (qx) qx.onclick = () => { G.view.q = ''; G.render(); };
    G.$$('[data-lt]', root).forEach((b) => (b.onclick = () => { G.view.listType = b.dataset.lt; G.render(); }));
    const fx = root.querySelector('#fx'); if (fx) fx.onclick = () => { G.view.listFilter = null; G.render(); };
    root.querySelector('#fCat').onclick = () => {
      const kind = G.view.listType === 'income' ? 'income' : 'expense';
      G.pickCat(kind, f && f.categoryId, (id) => { G.view.listFilter = { categoryId: id, label: G.cat(id).name }; G.render(); });
    };
    root.querySelector('#fAcc').onclick = () => {
      const s = G.sheet(`<h3 class="sheet-title">Conta</h3><div id="ac"></div>`);
      s.el.querySelector('#ac').appendChild(G.accountChips(f && f.accountId, (id) => { G.view.listFilter = { accountId: id, label: G.acc(id).name }; s.close(); G.render(); }));
    };
    G.bindTxRows(root);
  };

  // ======================= ANÁLISES =======================
  G.screens.insights = (root) => {
    const key = curMonth(), prevKey = G.addMonths(key, -1);
    const list = G.txInMonth(key);
    const tot = G.totals(list), prev = G.monthTotals(prevKey);
    const cats = G.byCategory(list, 'expense');
    const prevCats = {}; G.byCategory(G.txInMonth(prevKey), 'expense').forEach((c) => (prevCats[c.categoryId] = c.amount));
    const incomes = G.byCategory(list, 'income');
    const leaks = G.leaks(key);
    const isCurrent = key === G.monthKey(G.today());
    const day = isCurrent ? Number(G.today().slice(8, 10)) : G.daysInMonth(key);
    const savings = tot.income ? tot.net / tot.income : null;
    const flow = G.cashflow(key, 6);
    const merchants = G.topMerchants(list, 8);
    const wd = G.byWeekday(list);
    const fixedSet = new Set(G.detectSubscriptions(key).map((x) => G.norm(x.desc)));
    const fixed = G.sum(list.filter((t) => t.type === 'expense' && (t.recurringId || fixedSet.has(G.norm(t.desc)))), (t) => t.amount);
    const variable = tot.expense - fixed;
    const budget = G.budgetStatus(key);
    const avg6 = G.sum(flow.slice(0, 5), (m) => m.expense) / Math.max(1, flow.slice(0, 5).filter((m) => m.expense).length);
    const delta = (a, b) => (b ? (a - b) / b : null);
    const dTxt = (d, invert = false) => d == null ? '' : `<span class="delta ${(d > 0) !== invert ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${G.pct(Math.abs(d))}</span>`;

    root.innerHTML = `
      <header class="topbar"><h1>Análises</h1><div class="topbar-act" id="ms"></div></header>
      <div class="kpis">
        <div class="kpi"><small>Receitas</small><b class="pos">${G.money(tot.income)}</b>${dTxt(delta(tot.income, prev.income), true)}</div>
        <div class="kpi"><small>Despesas</small><b class="neg">${G.money(tot.expense)}</b>${dTxt(delta(tot.expense, prev.expense))}</div>
        <div class="kpi"><small>Sobrou</small><b class="${tot.net >= 0 ? 'pos' : 'neg'}">${G.money(tot.net, { sign: true })}</b><span class="muted small">vs ${G.money(prev.net)} em ${G.monthAbbr(prevKey)}</span></div>
        <div class="kpi"><small>Taxa de poupança</small><b>${savings == null ? '—' : G.pct(savings)}</b><span class="muted small">${savings == null ? 'sem receitas' : savings >= 0.2 ? 'ótimo (meta: 20%)' : savings >= 0.1 ? 'razoável (meta: 20%)' : savings >= 0 ? 'apertado (meta: 20%)' : 'no vermelho'}</span></div>
      </div>

      <div class="ins-grid">
        <section class="card span2">
          <div class="card-head"><h2>${G.icon('drop', 18)} Vazamentos e alertas</h2><span class="muted small">${leaks.length ? leaks.length + ' encontrado(s)' : ''}</span></div>
          ${leaks.length ? leaks.map((l, i) => `<button class="alert-row lvl-${l.level}" data-leak="${i}"><span class="alert-ic">${G.icon(l.icon, 18)}</span>
            <span class="alert-txt"><b>${G.esc(l.title)}</b><small>${l.text}</small></span><span class="alert-val">${G.money(l.value)}</span></button>`).join('')
            : `<div class="empty small">${G.icon('check', 30)}<p>Nenhum vazamento detectado neste mês. Quanto mais meses lançados, mais esperta fica esta análise.</p></div>`}
        </section>

        <section class="card">
          <div class="card-head"><h2>Para onde foi</h2><span class="muted small">${cats.length} categorias</span></div>
          ${cats.length ? `<div class="donut-wrap">${G.donut(cats.slice(0, 8).map((c) => ({ value: c.amount, color: G.cat(c.categoryId).color, label: G.cat(c.categoryId).name })).concat(cats.length > 8 ? [{ value: G.sum(cats.slice(8), (c) => c.amount), color: '#94A3B8', label: 'Outras' }] : []), { size: 190, center: G.moneyShort(tot.expense), sub: 'em despesas' })}</div>
          <div class="rank">${cats.map((c) => { const p = prevCats[c.categoryId]; const d = delta(c.amount, p); return `<button class="rank-row" data-cat="${c.categoryId}">${G.catBadge(G.cat(c.categoryId), 34)}
            <span class="tx-main"><span class="tx-title">${G.esc(G.cat(c.categoryId).name)}</span><span class="tx-sub">${G.pct(c.amount / tot.expense, 1)} · ${c.count} lançamento(s)${budgetNote(budget, c.categoryId)}</span></span>
            <span class="right"><b>${G.money(c.amount)}</b>${d == null ? '<small class="muted">novo</small>' : dTxt(d)}</span></button>`; }).join('')}</div>`
            : `<div class="empty small">${G.icon('pie', 30)}<p>Sem despesas neste mês.</p></div>`}
        </section>

        <section class="card">
          <div class="card-head"><h2>De onde veio</h2></div>
          ${incomes.length ? G.hbars(incomes.map((c) => ({ label: G.cat(c.categoryId).name, icon: G.cat(c.categoryId).icon, value: c.amount, color: G.cat(c.categoryId).color, note: G.pct(c.amount / tot.income) + ' das receitas', onclick: 'cat:' + c.categoryId })))
            : `<div class="empty small">${G.icon('arrowUp', 30)}<p>Sem receitas neste mês.</p></div>`}
          <div class="card-head mt"><h2>Fixos × variáveis</h2></div>
          ${tot.expense ? `<div class="stack-bar big"><i style="width:${fixed / tot.expense * 100}%;background:var(--transfer)"></i><i style="width:${variable / tot.expense * 100}%;background:var(--warn)"></i></div>
            <div class="legend"><span><i class="dot" style="background:var(--transfer)"></i>Fixos e assinaturas <b>${G.money(fixed)}</b></span><span><i class="dot" style="background:var(--warn)"></i>Variáveis <b>${G.money(variable)}</b></span></div>
            <p class="muted small">${tot.income && fixed ? `Seus gastos fixos comprometem ${G.pct(fixed / tot.income)} da renda. ${fixed / tot.income > 0.5 ? 'Acima de 50% deixa pouco espaço para imprevistos.' : 'Abaixo de 50% é saudável.'}` : 'É nos variáveis que dá para cortar rápido.'}</p>` : '<p class="muted small">Sem despesas.</p>'}
        </section>

        <section class="card span2">
          <div class="card-head"><h2>Ritmo de gastos</h2><span class="legend inline"><span><i class="dot" style="background:var(--brand)"></i>${G.monthName(key, false)}</span><span><i class="dot dash"></i>${G.monthName(prevKey, false)}</span></span></div>
          ${G.paceLine(G.dailyCumulative(key), G.dailyCumulative(prevKey), { upToDay: day })}
          <p class="muted small">${isCurrent && day >= 5 && tot.expense ? `No ritmo de ${G.money(Math.round(tot.expense / day))} por dia, o mês fecha perto de ${G.money(Math.round(tot.expense / day * G.daysInMonth(key)))} em despesas.` : `Média de ${G.money(Math.round(tot.expense / Math.max(1, day)))} por dia.`}</p>
        </section>

        <section class="card span2">
          <div class="card-head"><h2>Últimos 6 meses</h2><span class="legend inline"><span><i class="dot" style="background:var(--income)"></i>Receitas</span><span><i class="dot" style="background:var(--expense)"></i>Despesas</span></span></div>
          ${G.flowBars(flow)}
          <p class="muted small">${avg6 ? `Sua média de despesas nos meses anteriores é ${G.money(Math.round(avg6))}. ${tot.expense > avg6 * 1.1 ? 'Este mês está acima dela.' : tot.expense < avg6 * 0.9 ? 'Este mês está abaixo dela.' : 'Este mês está na média.'}` : 'Com mais meses lançados, aparece a sua tendência.'}</p>
        </section>

        <section class="card">
          <div class="card-head"><h2>Onde você mais gasta</h2></div>
          ${merchants.length ? G.hbars(merchants.map((m) => ({ label: m.desc, icon: G.cat(m.categoryId).icon, value: m.amount, color: G.cat(m.categoryId).color, note: m.count > 1 ? `${m.count} vezes · média ${G.money(Math.round(m.amount / m.count))}` : '' }))) : '<p class="muted small">Sem despesas.</p>'}
        </section>

        <section class="card">
          <div class="card-head"><h2>Dia da semana</h2></div>
          ${tot.expense ? G.vbars(wd, ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'], { highlight: wd.indexOf(Math.max(...wd)) }) + ((i) => `<p class="muted small">Você gasta mais ${i === 0 || i === 6 ? 'aos' : 'às'} ${G.WD[i]}s.</p>`)(wd.indexOf(Math.max(...wd))) : '<p class="muted small">Sem despesas.</p>'}
          <div class="card-head mt"><h2>Por conta / cartão</h2></div>
          ${G.byAccount(list).length ? G.hbars(G.byAccount(list).map((a) => ({ label: G.acc(a.accountId).name, value: a.amount, color: G.acc(a.accountId).color }))) : '<p class="muted small">—</p>'}
        </section>
      </div>`;
    root.querySelector('#ms').appendChild(G.monthSwitch(key, (k) => { G.view.month = k; G.render(); }));
    G.$$('[data-leak]', root).forEach((b) => (b.onclick = () => G.openLeak(leaks[b.dataset.leak], key)));
    G.$$('[data-cat]', root).forEach((b) => (b.onclick = () => G.openList({ categoryId: b.dataset.cat }, key)));
    G.$$('[data-act^="cat:"]', root).forEach((b) => (b.onclick = () => G.openList({ categoryId: b.dataset.act.slice(4) }, key)));
  };
  function budgetNote(budget, cid) {
    const r = budget.rows.find((x) => x.categoryId === cid);
    return r ? ` · ${G.pct(r.ratio)} do orçamento` : '';
  }
})(window.G);
