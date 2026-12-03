/* Telas do "Mais": contas e cartões, orçamento, metas, contas fixas, categorias,
   importar extrato e ajustes (IA, backup, tema). */
(function (G) {
  // ======================= MAIS =======================
  G.screens.more = (root) => {
    const items = [
      ['accounts', 'wallet', 'Contas e cartões', 'Saldos, faturas e limites'],
      ['budgets', 'target', 'Orçamento', 'Limite por categoria no mês'],
      ['goals', 'piggy', 'Metas e caixinhas', 'Guardar para um objetivo'],
      ['recurring', 'repeat', 'Contas fixas', 'Salário, aluguel, assinaturas'],
      ['categories', 'tag', 'Categorias', 'Criar, editar e organizar'],
      ['import', 'upload', 'Importar extrato', 'Arquivo OFX ou CSV do banco'],
      ['settings', 'settings', 'Ajustes', 'Leitura com IA, backup, tema'],
    ];
    root.innerHTML = `<header class="topbar"><h1>Mais</h1></header>
      <div class="more-grid">${items.map(([r, ic, t, s]) => `<a href="#${r}" class="more-item card"><span class="more-ic">${G.icon(ic, 22)}</span><span><b>${t}</b><small>${s}</small></span>${G.icon('right', 18, 'chev')}</a>`).join('')}</div>
      ${backupNudge()}`;
  };
  function backupNudge() {
    const lb = G.state.settings.lastBackup;
    const days = lb ? Math.floor((Date.now() - lb) / 864e5) : null;
    if (G.state.tx.length < 5 || (days != null && days < 30)) return '';
    return `<div class="warn-box mt">${G.icon('alert', 18)}<span>${days == null ? 'Você ainda não fez nenhuma cópia de segurança.' : `Última cópia de segurança há ${days} dias.`} Seus dados ficam só neste aparelho. <a href="#settings">Fazer backup</a></span></div>`;
  }
  G.backupNudge = backupNudge;

  // ======================= CONTAS =======================
  G.screens.accounts = (root) => {
    const accs = G.activeAccounts();
    const normal = accs.filter(G.isLiquid), invest = accs.filter(G.isInvest), cards = accs.filter((a) => a.type === 'credit');
    const accCard = (a) => { const b = G.accountBalance(a.id, G.today()); return `<button class="acc-card card" data-acc="${a.id}" style="--c:${a.color}">
        ${G.accBadge(a, 40)}<span class="acc-name">${G.esc(a.name)}<small>${G.ACCOUNT_TYPES[a.type].label}</small></span><b class="${b < 0 ? 'neg' : ''}">${G.money(b)}</b></button>`; };
    const liquid = G.liquidBalance(), invested = G.investedBalance();
    const toReview = G.purposeSuggestions().length;
    root.innerHTML = `<header class="topbar"><a href="#more" class="icon-btn">${G.icon('left')}</a><h1>Contas e cartões</h1><button class="btn sm primary" id="newAcc">${G.icon('plus', 16)} Nova</button></header>
      <div class="hero card slim"><div class="hero-top"><span>Disponível para despesas</span></div><div class="hero-value">${G.money(liquid)}</div>
        ${cards.length ? `<div class="hero-cards">${G.icon('card', 14)}<span>Cartões a pagar <b>${G.money(G.cardsToPay())}</b></span><span>livre de verdade <b>${G.money(liquid - G.cardsToPay())}</b></span></div>` : ''}
        ${invest.length ? `<div class="hero-cards">${G.icon('trend', 14)}<span>Investido <b>${G.money(invested)}</b></span><span>patrimônio total <b>${G.money(liquid + invested)}</b></span></div>` : ''}</div>
      ${toReview ? `<button class="info-box review-box" id="review">${G.icon('piggy', 18)}<span><b>${toReview === 1 ? '1 conta parece' : toReview + ' contas parecem'} ser de investimento ou reserva.</b> Confirme para ela${toReview === 1 ? '' : 's'} sair do saldo disponível.</span>${G.icon('right', 16)}</button>` : ''}
      <div class="sec-label row-label"><span>Dia a dia</span>${accs.length > 1 ? `<button class="link" id="reorder">${G.icon('swap', 14)} Organizar ordem</button>` : ''}</div>
      <div class="acc-grid">${normal.map(accCard).join('') || '<p class="muted">Nenhuma conta do dia a dia.</p>'}</div>
      ${invest.length ? `<div class="sec-label">Investimentos e reserva</div><div class="acc-grid">${invest.map(accCard).join('')}</div>` : ''}
      <div class="sec-label">Cartões de crédito</div>
      <div class="acc-grid">${cards.map((a) => G.cardVisual(a)).join('') || `<button class="card add-card" id="newCard">${G.icon('plus', 22)} Adicionar cartão de crédito</button>`}</div>
      <p class="hint">${G.icon('info', 14)} Cada compra no cartão fica gravada na fatura escolhida ao lançar. Pagar a fatura é uma transferência da conta para o cartão — não conta como gasto de novo.</p>
      <p class="hint">${G.icon('info', 14)} Contas de investimento e reserva ficam fora do saldo disponível e da previsão. Passar dinheiro para elas é um <b>aporte</b>, e tirar é um <b>resgate</b>: são transferências, não contam como despesa nem receita.</p>`;
    const rv = root.querySelector('#review'); if (rv) rv.onclick = () => G.reviewPurposes();
    root.querySelector('#newAcc').onclick = () => G.editAccount(null);
    const ro = root.querySelector('#reorder'); if (ro) ro.onclick = () => G.openReorder();
    const nc = root.querySelector('#newCard'); if (nc) nc.onclick = () => G.editAccount(null, 'credit');
    G.$$('[data-acc]', root).forEach((b) => (b.onclick = () => G.accountDetail(b.dataset.acc)));
    G.$$('[data-card]', root).forEach((b) => (b.onclick = () => G.openInvoice(b.dataset.card, G.focusInvoiceKey(G.acc(b.dataset.card)))));
  };

  // ordem das contas e cartões: é a mesma em todo o app (Início, "Pago com", filtros)
  G.openReorder = () => {
    const s = G.sheet(`<h3 class="sheet-title">Organizar contas e cartões</h3>
      <p class="muted">Use as setas para subir ou descer. Essa ordem vale no app inteiro — inclusive nas opções de "Pago com".</p><div id="ro"></div>
      <div class="row-btns"><button class="btn primary" data-close>Pronto</button></div>`, { wide: true });
    const box = s.el.querySelector('#ro');
    const groupOf = (a) => (a.type === 'credit' ? 2 : G.isInvest(a) ? 1 : 0);
    const groups = [['Dia a dia', (a) => groupOf(a) === 0], ['Investimentos e reserva', (a) => groupOf(a) === 1], ['Cartões de crédito', (a) => groupOf(a) === 2]];
    const paint = () => {
      box.innerHTML = groups.map(([label, ok]) => {
        const list = G.activeAccounts().filter(ok);
        if (!list.length) return '';
        return `<div class="sec-label">${label}</div><div class="card flush ro-list">${list.map((a, i) => `<div class="ro-row">
          ${G.accBadge(a, 34)}<span class="ro-name">${G.esc(a.name)}<small>${G.ACCOUNT_TYPES[a.type].label}</small></span>
          <button class="icon-btn" data-mv="-1" data-id="${a.id}" ${i === 0 ? 'disabled' : ''} aria-label="Subir">${G.icon('up', 20)}</button>
          <button class="icon-btn" data-mv="1" data-id="${a.id}" ${i === list.length - 1 ? 'disabled' : ''} aria-label="Descer">${G.icon('down', 20)}</button></div>`).join('')}</div>`;
      }).join('');
      G.$$('[data-mv]', box).forEach((b) => (b.onclick = () => {
        const arr = G.state.accounts, a = arr.find((x) => x.id === b.dataset.id), g = groupOf(a);
        // troca com a vizinha do MESMO grupo (dia a dia, investimentos, cartões), pulando as arquivadas
        const peers = arr.filter((x) => !x.archived && groupOf(x) === g);
        const j = peers.indexOf(a) + Number(b.dataset.mv), other = peers[j];
        if (!other) return;
        const ia = arr.indexOf(a), io = arr.indexOf(other);
        [arr[ia], arr[io]] = [arr[io], arr[ia]];
        G.vibrate && G.vibrate(8);
        G.save(); paint(); G.render();
        const moved = box.querySelector(`[data-id="${a.id}"]`);
        if (moved) moved.closest('.ro-row').classList.add('ro-moved');
      }));
    };
    paint();
  };

  // contas antigas que parecem investimento (pelo tipo ou nome) e ainda não tiveram a finalidade escolhida
  G.purposeSuggestions = () => G.activeAccounts().filter((a) => a.type !== 'credit' && !a.purpose && G.suggestInvest(a));
  G.reviewPurposes = () => {
    const accs = G.activeAccounts().filter((a) => a.type !== 'credit');
    const pick = {};
    accs.forEach((a) => (pick[a.id] = a.purpose || (G.suggestInvest(a) ? 'invest' : 'liquid')));
    const s = G.sheet(`<h3 class="sheet-title">Qual dinheiro é para as despesas?</h3>
      <p class="muted">O saldo disponível, a previsão e o aviso de saldo negativo passam a contar só as contas do <b>dia a dia</b>. Poupança e investimentos aparecem à parte, como patrimônio. Marcamos as que parecem ser de investimento — confira:</p>
      <div class="card flush rv-list">${accs.map((a) => `<div class="rv-row">${G.accBadge(a, 34)}<span class="ro-name">${G.esc(a.name)}<small>${G.money(G.accountBalance(a.id, G.today()))}${!a.purpose && G.suggestInvest(a) ? ' · sugestão' : ''}</small></span>
        <div class="seg"><button data-rv="${a.id}" data-v="liquid">Dia a dia</button><button data-rv="${a.id}" data-v="invest">Investido</button></div></div>`).join('')}</div>
      <div class="cov-preview" id="rvPrev"></div>
      <div class="row-btns"><button class="btn ghost" data-close>Depois</button><button class="btn primary" id="rvOk">Confirmar</button></div>`, { wide: true });
    const el = s.el;
    const paint = () => {
      G.$$('[data-rv]', el).forEach((b) => b.classList.toggle('on', pick[b.dataset.rv] === b.dataset.v));
      const sum = (v) => G.sum(accs.filter((a) => pick[a.id] === v), (a) => G.accountBalance(a.id, G.today()));
      el.querySelector('#rvPrev').innerHTML = `<div><small>Disponível</small><b>${G.money(sum('liquid'))}</b></div><div><small>Investido</small><b>${G.money(sum('invest'))}</b></div>`;
    };
    paint();
    G.$$('[data-rv]', el).forEach((b) => (b.onclick = () => { pick[b.dataset.rv] = b.dataset.v; paint(); }));
    el.querySelector('#rvOk').onclick = () => {
      accs.forEach((a) => (G.state.accounts.find((x) => x.id === a.id).purpose = pick[a.id]));
      G.state.settings.purposeReviewed = true;
      G.save(); s.close(); G.render(); G.toast('Contas organizadas');
    };
  };

  G.accountDetail = (id) => {
    const a = G.acc(id);
    const list = G.state.tx.filter((t) => t.accountId === id || t.toAccountId === id).sort((x, y) => y.date.localeCompare(x.date)).slice(0, 60);
    const s = G.sheet(`<div class="add-head"><button class="icon-btn" data-close>${G.icon('x')}</button><h3 class="sheet-title" style="margin:0">${G.esc(a.name)}</h3><button class="icon-btn" id="ed">${G.icon('edit')}</button></div>
      <div class="hero card slim" style="--brand:${a.color}"><div class="hero-top"><span>Saldo hoje</span>${a.type === 'credit' ? '' : `<span class="pill">${G.isInvest(a) ? 'investimento · fora do disponível' : 'dia a dia'}</span>`}</div><div class="hero-value">${G.money(G.accountBalance(id, G.today()))}</div>
      <div class="hero-sub">Saldo inicial ${G.money(a.initial || 0)}</div>
      <button class="btn sm hero-btn" id="adj">${G.icon('edit', 16)} Corrigir saldo</button></div>
      <div class="sec-label">Movimentações recentes</div><div class="flush-list card flush">${list.map(G.txRow).join('') || '<div class="empty small">Sem movimentações.</div>'}</div>`, { wide: true });
    s.el.querySelector('#ed').onclick = () => { s.close(); G.editAccount(a); };
    s.el.querySelector('#adj').onclick = (e) => { e.preventDefault(); s.close(); G.adjustBalance(a); };
    G.bindTxRows(s.el);
  };

  // corrigir saldo: lança um ajuste em vez de mexer no histórico
  G.adjustBalance = (a) => {
    const cur = G.accountBalance(a.id, G.today());
    const s = G.sheet(`<h3 class="sheet-title">Corrigir saldo — ${G.esc(a.name)}</h3><p class="muted">Hoje o app calcula ${G.money(cur, { force: true })}. Quanto tem de verdade?</p>
      <label class="field"><span>Saldo real</span><input id="nb" inputmode="decimal" value="${(cur / 100).toFixed(2).replace('.', ',')}"></label>
      <p class="muted small">A diferença corrige o saldo inicial da conta — não aparece como gasto nem receita nas análises.</p>
      <div class="row-btns"><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="ok">Corrigir</button></div>`);
    s.el.querySelector('#ok').onclick = () => {
      const v = G.parseMoney(s.el.querySelector('#nb').value), diff = v - cur;
      if (diff) { a.initial = (a.initial || 0) + diff; G.save(); G.render(); G.toast('Saldo corrigido'); }
      s.close();
    };
  };

  G.editAccount = (acc, presetType = 'checking') => {
    const a = acc ? { ...acc } : { id: 'a' + G.uid(), name: '', type: presetType, color: G.PALETTE[Math.floor(Math.random() * 16)], initial: 0, closingDay: 3, dueDay: 10, limit: 0 };
    // finalidade: a gravada; numa conta nova, segue o tipo até o usuário escolher
    let purposeTouched = !!(acc && acc.purpose);
    if (!a.purpose) a.purpose = !acc && (a.type === 'savings' || a.type === 'invest') ? 'invest' : 'liquid';
    const s = G.sheet(`<h3 class="sheet-title">${acc ? 'Editar conta' : 'Nova conta'}</h3>
      <div class="field"><span>Tipo</span><div class="chips">${Object.entries(G.ACCOUNT_TYPES).map(([k, v]) => `<button class="chip ${a.type === k ? 'on' : ''}" data-ty="${k}">${G.icon(v.icon, 16)}${v.label}</button>`).join('')}</div></div>
      <label class="field"><span>Nome</span><input id="an" value="${G.esc(a.name)}" placeholder="Ex.: Nubank, Itaú, Carteira"></label>
      <div class="field" id="purF"><span>Para que serve</span><div class="purpose-pick">
        <button class="purpose-opt" data-pu="liquid">${G.icon('wallet', 20)}<b>Dia a dia</b><small>Paga as despesas. Entra no saldo disponível.</small></button>
        <button class="purpose-opt" data-pu="invest">${G.icon('trend', 20)}<b>Investimento ou reserva</b><small>Poupança, CDB, Tesouro, ações… Fica fora do disponível.</small></button>
      </div></div>
      <label class="field" id="initF"><span>Saldo atual</span><input id="ai" inputmode="decimal" value="${a.initial ? (a.initial / 100).toFixed(2).replace('.', ',') : ''}" placeholder="0,00"></label>
      <div id="ccF" class="two">
        <label class="field"><span>Dia do fechamento</span><input id="cd" type="number" min="1" max="31" value="${a.closingDay || 3}"></label>
        <label class="field"><span>Dia do vencimento</span><input id="dd" type="number" min="1" max="31" value="${a.dueDay || 10}"></label>
        <label class="field" style="grid-column:1/-1"><span>Limite</span><input id="lm" inputmode="decimal" value="${a.limit ? (a.limit / 100).toFixed(2).replace('.', ',') : ''}" placeholder="opcional"></label>
      </div>
      <div class="field"><span>Cor</span><div class="color-grid">${G.PALETTE.map((p) => `<button class="color ${p === a.color ? 'on' : ''}" style="background:${p}" data-c="${p}"></button>`).join('')}</div></div>
      <div class="row-btns">${acc ? `<button class="btn ghost danger-text" id="arch">${G.icon('trash', 18)} Arquivar</button>` : ''}<button class="btn primary" id="ok">Salvar</button></div>`);
    const el = s.el;
    const paint = () => {
      el.querySelector('#ccF').classList.toggle('hidden', a.type !== 'credit'); el.querySelector('#initF').classList.toggle('hidden', a.type === 'credit' || !!acc);
      el.querySelector('#purF').classList.toggle('hidden', a.type === 'credit');
      G.$$('[data-pu]', el).forEach((x) => x.classList.toggle('on', x.dataset.pu === a.purpose));
    };
    paint();
    G.$$('[data-ty]', el).forEach((b) => (b.onclick = () => {
      a.type = b.dataset.ty; G.$$('[data-ty]', el).forEach((x) => x.classList.toggle('on', x === b));
      if (!purposeTouched) a.purpose = a.type === 'savings' || a.type === 'invest' ? 'invest' : 'liquid';
      paint();
    }));
    G.$$('[data-pu]', el).forEach((b) => (b.onclick = () => { a.purpose = b.dataset.pu; purposeTouched = true; paint(); }));
    G.$$('.color', el).forEach((b) => (b.onclick = () => { a.color = b.dataset.c; G.$$('.color', el).forEach((x) => x.classList.toggle('on', x === b)); }));
    el.querySelector('#ok').onclick = () => {
      a.name = el.querySelector('#an').value.trim();
      if (!a.name) { el.querySelector('#an').focus(); return; }
      if (!acc) a.initial = a.type === 'credit' ? 0 : G.parseMoney(el.querySelector('#ai').value);
      a.closingDay = Math.max(1, Math.min(31, Number(el.querySelector('#cd').value) || 3));
      a.dueDay = Math.max(1, Math.min(31, Number(el.querySelector('#dd').value) || 10));
      a.limit = G.parseMoney(el.querySelector('#lm').value);
      if (a.type === 'credit') delete a.purpose;
      if (acc) Object.assign(G.state.accounts.find((x) => x.id === acc.id), a); else G.state.accounts.push(a);
      G.save(); G.render(); s.close(); G.toast(acc ? 'Conta atualizada' : 'Conta criada');
    };
    const ar = el.querySelector('#arch');
    if (ar) ar.onclick = async () => {
      s.close();
      if (await G.confirm('Arquivar conta?', 'Ela some das listas, mas os lançamentos antigos continuam nas análises.', { ok: 'Arquivar', danger: true })) {
        G.state.accounts.find((x) => x.id === acc.id).archived = true; G.save(); G.render();
      }
    };
  };

  // fatura do cartão, mês a mês: situação, pagar o que falta, o que já está comprometido nas próximas
  G.openInvoice = (accId, key = null) => {
    const a = G.acc(accId), cur = G.currentInvoiceKey(a);
    key = key || G.focusInvoiceKey(a);
    const inv = G.invoice(accId, key);
    const parc = inv.items.filter((t) => t.installment), single = inv.items.filter((t) => !t.installment);
    const cats = G.byCategory(inv.items, 'expense');
    // a fileira começa na fatura aberta (ou na antiga que está sendo vista) e mostra as próximas
    const first = key < G.addMonths(cur, -1) ? key : G.addMonths(cur, -1);
    const strip = [0, 1, 2, 3, 4, 5].map((i) => G.addMonths(first, i)).map((k) => ({ k, inv: G.invoice(accId, k) }));
    const max = Math.max(1, ...strip.map((x) => x.inv.total));
    const list = (arr) => `<div class="card flush">${arr.sort((x, y) => y.date.localeCompare(x.date)).map(G.txRow).join('')}</div>`;
    const s = G.sheet(`<div class="add-head"><button class="icon-btn" data-close>${G.icon('x')}</button><h3 class="sheet-title" style="margin:0">${G.esc(a.name)}</h3><button class="icon-btn" id="ed" title="Fechamento e vencimento">${G.icon('settings')}</button></div>
      ${G.dupBanner((g) => inv.items.some((t) => t.installment && t.installment.group === g))}
      <div class="month-switch center-row"><button class="icon-btn" data-m="-1">${G.icon('left')}</button><span class="month-label">Fatura de ${G.monthName(key)}</span><button class="icon-btn" data-m="1">${G.icon('right')}</button></div>
      ${G.cardVisual(a, { key, tag: 'div' })}
      <div class="inv-facts"><span><small>Compras</small><b>${single.length}</b></span><span><small>Parcelas</small><b>${parc.length}</b></span><span><small>Pago</small><b>${G.money(inv.paid)}</b></span><span><small>Falta</small><b class="${inv.left ? 'neg' : ''}">${G.money(inv.left)}</b></span></div>
      ${inv.left > 0 ? `<button class="btn ${inv.status === 'open' ? 'ghost' : 'primary'} big wide-btn" id="pay">${G.icon('check', 18)} ${inv.status === 'open' ? 'Antecipar pagamento de ' : 'Pagar '}${G.money(inv.left)}</button>`
        : inv.status === 'paid' ? `<div class="inv-paid">${G.icon('check', 18)} Fatura paga${inv.paid > inv.total ? ` · pago a mais ${G.money(inv.paid - inv.total)}` : ''}</div>` : ''}
      <div class="row-btns inv-tools"><button class="btn ghost" id="addHere">${G.icon('plus', 18)} Nova compra</button><button class="btn ghost" id="audit">${G.icon('scan', 18)} Conferir fatura</button></div>
      ${(a.audited || {})[key] ? `<div class="aud-stamp">${G.icon('check', 15)}<span>Conferida com a fatura do banco em ${G.shortDate(a.audited[key].at)}${a.audited[key].bank != null ? ` · banco ${G.money(a.audited[key].bank)}` : ''}${a.audited[key].bank != null && a.audited[key].bank !== inv.total ? ` · <b class="neg">hoje ${G.money(inv.total)}</b>` : ''}</span>${a.audited[key].undo ? '<button class="link" id="auUndo">desfazer</button>' : ''}</div>` : ''}
      <div class="sec-label">Faturas</div>
      <div class="inv-strip">${strip.map(({ k, inv: x }) => `<button data-k="${k}" class="${k === key ? 'on' : ''} st-${x.status}"><span class="bar"><i style="height:${Math.max(4, (x.total / max) * 100)}%"></i></span>
        <b>${x.total > 0 ? G.moneyShort(x.total) : '—'}</b><small>${G.cap(G.monthAbbr(k))}</small><em>${x.status === 'paid' ? 'paga' : k === cur ? 'atual' : x.status === 'open' ? '' : x.label}</em></button>`).join('')}</div>
      <p class="hint">${G.icon('info', 14)} As barras já contam as parcelas das próximas faturas.</p>
      ${parc.length ? `<div class="sec-label">Parcelas (${parc.length}) · ${G.money(G.sum(parc, (t) => t.amount))}</div>${list(parc)}` : ''}
      ${single.length ? `<div class="sec-label">Compras (${single.length}) · ${G.money(G.sum(single, (t) => t.amount))}</div>${list(single)}` : ''}
      ${!inv.items.length ? '<div class="card"><div class="empty small">Nenhuma compra nesta fatura.</div></div>' : ''}
      ${cats.length > 1 ? `<div class="sec-label">Por categoria</div>${G.hbars(cats.slice(0, 6).map((c) => ({ label: G.cat(c.categoryId).name, icon: G.cat(c.categoryId).icon, value: c.amount, color: G.cat(c.categoryId).color })))}` : ''}`, { wide: true });
    const go = (k) => { s.close(); setTimeout(() => G.openInvoice(accId, k), 50); };
    G.$$('[data-m]', s.el).forEach((b) => (b.onclick = () => go(G.addMonths(key, Number(b.dataset.m)))));
    G.$$('.inv-strip [data-k]', s.el).forEach((b) => (b.onclick = () => { if (b.dataset.k !== key) go(b.dataset.k); }));
    s.el.querySelector('#ed').onclick = () => { s.close(); G.editAccount(a); };
    G.bindDupBanner(s.el, () => s.close());
    s.el.querySelector('#addHere').onclick = () => { s.close(); setTimeout(() => G.openAdd({ type: 'expense', preset: { accountId: accId, invoice: key } }), 200); };
    s.el.querySelector('#audit').onclick = () => { s.close(); setTimeout(() => G.openAudit(accId, key), 200); };
    const au = s.el.querySelector('#auUndo'); if (au) au.onclick = () => { s.close(); setTimeout(() => G.undoAudit(accId, key), 200); };
    const pay = s.el.querySelector('#pay');
    // o pagamento leva a fatura gravada: não depende mais da data cair "perto" do vencimento
    if (pay) pay.onclick = () => { s.close(); G.openAdd({ type: 'transfer', preset: { amount: inv.left, toAccountId: accId, payInvoice: key, desc: `Fatura ${a.name} ${G.monthName(key, false)}`, accountId: (G.activeAccounts().find((x) => x.type === 'checking') || {}).id, date: G.today() } }); };
    G.bindTxRows(s.el);
  };

  // ======================= COMPRA PARCELADA =======================
  G.openPlan = (group) => {
    const list = G.planOf(group);
    if (!list.length) return;
    const t0 = list[0], acc = G.acc(t0.accountId), total = t0.installment.total, credit = acc.type === 'credit' && t0.type === 'expense';
    const name = (t0.desc || '').replace(/\s*\(\d+\/\d+\)$/, '') || G.cat(t0.categoryId).name;
    const before = t0.installment.n - 1;
    const st = list.map((t) => ({ t, s: G.parcelStatus(t), key: credit ? G.txInvoiceKey(acc, t) : null }));
    const open = st.filter((x) => x.s[0] !== 'paid'), done = before + st.length - open.length;
    const per = list[list.length - 1].amount, next = open[0];
    const reopen = () => setTimeout(() => G.openPlan(group), 220);
    const s = G.sheet(`<div class="add-head"><button class="icon-btn" data-close>${G.icon('x')}</button><h3 class="sheet-title" style="margin:0">Compra parcelada</h3><button class="icon-btn danger-text" id="pDel" title="Apagar a compra">${G.icon('trash')}</button></div>
      ${G.dupBanner((g) => g === group)}
      <div class="plan-hero card" style="--c:${acc.color}">
        <div class="ph-top">${G.catBadge(G.cat(t0.categoryId), 46)}<div><b>${G.esc(name)}</b><small>${G.esc(G.cat(t0.categoryId).name)} · ${G.esc(acc.name)}</small></div></div>
        <div class="ph-nums"><div><small>Parcela</small><b>${G.money(per)}</b></div><div><small>Parcelas</small><b>${total}x</b></div><div><small>Falta pagar</small><b>${G.money(G.sum(open, (x) => x.t.amount))}</b></div></div>
        ${G.progress(done / total)}
        <small class="ph-sub">${done} de ${total} pagas${before ? ` (${before} antes do app)` : ''}${next ? ` · próxima: ${next.t.installment.n}/${total} ${credit ? 'na fatura de ' + G.monthName(next.key, false) : 'em ' + G.shortDate(next.t.date)}` : ' · quitada'}</small>
      </div>
      <div class="plan-actions">
        <button class="plan-act" id="pVal">${G.icon('edit', 20)}<span>Valor da parcela</span></button>
        <button class="plan-act" id="pInfo">${G.icon('tag', 20)}<span>Nome e categoria</span></button>
      </div>
      <div class="plan-move"><span>${credit ? 'Todas as parcelas para a fatura' : 'Todas as parcelas para o mês'}</span>
        <div><button class="btn sm ghost" data-mv="-1">${G.icon('left', 16)} anterior</button><button class="btn sm ghost" data-mv="1">seguinte ${G.icon('right', 16)}</button></div></div>
      <div class="sec-label">Parcelas</div>
      <div class="card flush plan-list">
        ${before ? `<div class="pl-row ghost"><span class="pill">${before === 1 ? '1' : '1–' + before}/${total}</span><span class="pl-mid"><b>Pagas antes de usar o app</b><small>não entram nas contas</small></span><span></span><span></span></div>` : ''}
        ${st.map(({ t, s: ps, key }) => `<button class="pl-row" data-id="${t.id}"><span class="pill">${t.installment.n}/${total}</span>
          <span class="pl-mid"><b>${credit ? 'Fatura de ' + G.monthName(key) : G.cap(G.monthName(G.monthKey(t.date)))}</b><small>${credit ? 'vence ' + G.shortDate(G.invoiceDue(acc, key)) : G.shortDate(t.date)}</small></span>
          <span class="pl-st st-${ps[0]}">${ps[1]}</span><b class="pl-amt">${G.money(t.amount)}</b></button>`).join('')}
      </div>
      <p class="hint">${G.icon('info', 14)} Toque numa parcela para mudar só ela — o valor, a fatura ou apagar.</p>`, { wide: true });
    const el = s.el;
    G.bindDupBanner(el, () => s.close());
    G.$$('.pl-row[data-id]', el).forEach((b) => (b.onclick = () => { s.close(); setTimeout(() => G.openAdd({ edit: G.state.tx.find((x) => x.id === b.dataset.id) }), 200); }));
    // mover a compra inteira: cada parcela vai uma fatura (um mês) para o lado, todas juntas
    G.$$('[data-mv]', el).forEach((b) => (b.onclick = () => {
      const k = Number(b.dataset.mv), day = Math.max(...list.map((t) => Number(t.date.slice(8, 10))));
      G.snapshot();
      for (const t of list) {
        if (credit) t.invoice = G.addMonths(G.txInvoiceKey(acc, t), k);
        t.date = G.dateInMonth(G.addMonths(G.monthKey(t.date), k), day);
        if (t.pending) t.due = t.date;
      }
      G.save(); G.render(); s.close(); reopen();
      G.toast(credit ? `A ${list[0].installment.n}ª parcela agora está na fatura de ${G.monthName(list[0].invoice, false)}` : 'Parcelas movidas', { undo: true });
    }));
    el.querySelector('#pVal').onclick = () => {
      const unpaid = open.length;
      const v = G.sheet(`<h3 class="sheet-title">Valor da parcela</h3>
        <p class="muted">${G.esc(name)} · ${total}x</p>
        <label class="field"><span>Cada parcela vale</span><input id="pv" inputmode="decimal" value="${(per / 100).toFixed(2).replace('.', ',')}"></label>
        <div class="field"><span>Mudar em</span><div class="chips" id="pw"><button class="chip on" data-w="all">Todas (${list.length})</button>${unpaid && unpaid < list.length ? `<button class="chip" data-w="open">Só as que faltam (${unpaid})</button>` : ''}</div></div>
        <p class="muted small" id="pvTot"></p>
        <div class="row-btns"><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="ok">Salvar</button></div>`);
      let who = 'all';
      const tot = () => { const n = G.parseMoney(v.el.querySelector('#pv').value); v.el.querySelector('#pvTot').textContent = n ? `A compra inteira passa a valer ${G.money(n * total, { force: true })} (${total}x de ${G.money(n, { force: true })}).` : ''; };
      v.el.querySelector('#pv').oninput = tot; tot();
      G.$$('#pw .chip', v.el).forEach((c) => (c.onclick = () => { who = c.dataset.w; G.$$('#pw .chip', v.el).forEach((x) => x.classList.toggle('on', x === c)); }));
      v.el.querySelector('#ok').onclick = () => {
        const n = G.parseMoney(v.el.querySelector('#pv').value);
        if (!n) return;
        G.snapshot();
        const target = who === 'open' ? open.map((x) => x.t) : list;
        target.forEach((t) => { t.amount = n; delete t.splits; });
        G.save(); G.render(); v.close(); s.close(); reopen();
        G.toast(`${target.length} parcela(s) com ${G.money(n, { force: true })}`, { undo: true });
      };
    };
    el.querySelector('#pInfo').onclick = () => {
      let cat = t0.categoryId;
      const v = G.sheet(`<h3 class="sheet-title">Nome e categoria</h3>
        <label class="field"><span>Nome da compra</span><input id="pn" value="${G.esc(name)}" maxlength="70"></label>
        <div class="sec-label">Categoria</div><div id="pc"></div>
        <div class="row-btns"><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="ok">Salvar em todas</button></div>`, { wide: true });
      v.el.querySelector('#pc').appendChild(G.catGrid('expense', cat, (id) => (cat = id), { compact: true }));
      v.el.querySelector('#ok').onclick = () => {
        const nm = v.el.querySelector('#pn').value.trim() || name;
        G.snapshot();
        list.forEach((t) => { t.desc = `${nm} (${t.installment.n}/${total})`; t.categoryId = cat; delete t.splits; });
        G.learn(nm, cat, 'expense');
        G.save(); G.render(); v.close(); s.close(); reopen(); G.toast('Compra atualizada', { undo: true });
      };
    };
    el.querySelector('#pDel').onclick = async () => {
      if (!(await G.confirm('Apagar a compra inteira?', `Apaga as ${list.length} parcelas lançadas de "${G.esc(name)}". Dá para desfazer logo depois.`, { ok: 'Apagar todas', danger: true }))) return;
      G.snapshot();
      G.removeTx(list.map((t) => t.id));
      G.save(); G.render(); s.close(); G.toast(`${list.length} parcelas apagadas`, { undo: true, icon: 'trash' });
    };
  };

  // ======================= COMPRAS REPETIDAS =======================
  G.openDupPlans = (groups) => {
    const plans = groups.map((g) => G.planOf(g)).filter((l) => l.length);
    if (plans.length < 2) return;
    const acc = G.acc(plans[0][0].accountId), credit = acc.type === 'credit';
    const when = (t) => (credit ? G.cap(G.monthAbbr(G.txInvoiceKey(acc, t))) + ' ' + G.txInvoiceKey(acc, t).slice(2, 4) : G.shortDate(t.date));
    const card = (list, i) => {
      const t0 = list[0], tot = t0.installment.total, per = list[list.length - 1].amount;
      // a compra em que cada parcela vale o total de outra — o engano de digitar o total como parcela
      const bloated = plans.some((o) => o !== list && Math.abs(per - G.sum([o[o.length - 1]], (t) => t.amount) * tot) <= tot);
      return `<div class="card dup-card">
        <div class="dup-top"><b>${G.esc(G.baseName(t0))}</b><span class="pill">${tot}x</span></div>
        <div class="dup-nums"><div><small>Parcela</small><b>${G.money(per)}</b></div><div><small>Lançadas</small><b>${list.length} (${t0.installment.n}ª a ${list[list.length - 1].installment.n}ª)</b></div><div><small>Soma</small><b>${G.money(G.sum(list, (t) => t.amount))}</b></div></div>
        <small class="muted">${credit ? 'Faturas' : 'Meses'}: ${when(t0)} → ${when(list[list.length - 1])} · lançada em ${G.shortDate(new Date(t0.createdAt || Date.now()).toISOString().slice(0, 10))}</small>
        ${bloated ? `<div class="cc-warn">${G.icon('alert', 16)}<span>Cada parcela desta vale o total da outra compra — parece que o valor total foi lançado como parcela.</span></div>` : ''}
        <div class="row-btns"><button class="btn ghost" data-see="${i}">Ver parcelas</button><button class="btn danger" data-del="${i}">${G.icon('trash', 16)} Apagar esta</button></div></div>`;
    };
    const s = G.sheet(`<h3 class="sheet-title">Compras repetidas?</h3>
      <p class="muted">Estas compras têm o mesmo nome no ${credit ? 'cartão' : 'conta'} ${G.esc(acc.name)} e parcelas nas mesmas ${credit ? 'faturas' : 'meses'} — por isso aparecem em dobro. Apague a que estiver errada.</p>
      ${plans.map(card).join('')}
      <button class="btn ghost wide-btn" id="notDup">Não são repetidas — são compras diferentes</button>`, { wide: true });
    G.$$('[data-see]', s.el).forEach((b) => (b.onclick = () => { s.close(); setTimeout(() => G.openPlan(plans[b.dataset.see][0].installment.group), 200); }));
    G.$$('[data-del]', s.el).forEach((b) => (b.onclick = async () => {
      const list = plans[b.dataset.del];
      if (!(await G.confirm('Apagar esta compra?', `Apaga as ${list.length} parcelas de "${G.esc(G.baseName(list[0]))}" desta linha. A outra fica.`, { ok: 'Apagar', danger: true }))) return;
      G.snapshot();
      G.removeTx(list.map((t) => t.id));
      G.save(); G.render(); s.close();
      G.toast(`${list.length} parcelas repetidas apagadas`, { undo: true, icon: 'trash' });
    }));
    s.el.querySelector('#notDup').onclick = () => {
      const st = G.state.settings;
      st.dupIgnore = [...(st.dupIgnore || []), groups.slice().sort().join(',')];
      G.save(); G.render(); s.close(); G.toast('Certo, não vou mais avisar sobre essas');
    };
  };
  // aviso de repetidas: na fatura, mostra só as que têm parcela nela
  G.dupBanner = (filter = null) => {
    const sets = G.duplicatePlans().filter((set) => !filter || set.some(filter));
    if (!sets.length) return '';
    const names = sets.map((set) => G.esc(G.baseName(G.planOf(set[0])[0]))).join(', ');
    return `<button class="dup-alert" data-dups='${JSON.stringify(sets)}'>${G.icon('alert', 18)}<span><b>${sets.length === 1 ? 'Compra parcelada repetida' : sets.length + ' compras parceladas repetidas'}</b>${names} aparece em dobro</span><em>Revisar</em></button>`;
  };
  G.bindDupBanner = (root, before) => {
    G.$$('[data-dups]', root).forEach((b) => (b.onclick = () => {
      const sets = JSON.parse(b.dataset.dups);
      before && before();
      setTimeout(() => G.openDupPlans(sets[0]), before ? 200 : 0);
    }));
  };

  // ======================= ORÇAMENTO =======================
  G.screens.budgets = (root) => {
    const key = G.view.month || G.monthKey(G.today());
    const st = G.budgetStatus(key);
    // sugestão: média dos últimos 3 meses arredondada para cima
    const avg = {};
    const past = [1, 2, 3].map((i) => G.txInMonth(G.addMonths(key, -i))).filter((l) => l.length);
    for (const l of past) for (const e of G.byCategory(l, 'expense')) avg[e.categoryId] = (avg[e.categoryId] || 0) + e.amount / past.length;
    const spent = {}; G.byCategory(G.txInMonth(key), 'expense').forEach((e) => (spent[e.categoryId] = e.amount));
    const cats = G.cats('expense').slice().sort((a, b) => (G.state.budgets[b.id] ? 1 : 0) - (G.state.budgets[a.id] ? 1 : 0) || (avg[b.id] || 0) - (avg[a.id] || 0));
    const income = G.monthTotals(G.addMonths(key, -1)).income || G.monthTotals(key).income;
    root.innerHTML = `<header class="topbar"><a href="#more" class="icon-btn">${G.icon('left')}</a><h1>Orçamento</h1><div class="topbar-act" id="ms"></div></header>
      <div class="hero card slim"><div class="hero-top"><span>Gasto nas categorias com limite</span><span>${G.pct(st.expected)} do mês</span></div>
        <div class="hero-value">${G.money(st.spent)} <small>de ${G.money(st.limit)}</small></div>${G.progress(st.limit ? st.spent / st.limit : 0)}
        ${income && st.limit ? `<div class="hero-sub">O orçamento total equivale a ${G.pct(st.limit / income)} da sua renda.</div>` : ''}</div>
      ${Object.keys(avg).length ? `<button class="btn ghost wide-btn" id="auto">${G.icon('sparkles', 18)} Sugerir limites pela minha média</button>` : ''}
      <div class="card flush">${cats.map((c) => { const lim = G.state.budgets[c.id] || 0, sp = spent[c.id] || 0, r = st.rows.find((x) => x.categoryId === c.id); return `<button class="budget-item" data-c="${c.id}">
        ${G.catBadge(c, 36)}<span class="tx-main"><span class="tx-title">${G.esc(c.name)}</span><span class="tx-sub">${lim ? `${G.money(sp)} de ${G.money(lim)}${r && r.projected > lim && r.state !== 'over' ? ` · projeção ${G.money(r.projected)}` : ''}` : avg[c.id] ? `média ${G.money(Math.round(avg[c.id]))}/mês · sem limite` : 'sem limite'}</span>
        ${lim ? G.progress(sp / lim, r ? r.state : '') : ''}</span><b class="${r ? r.state : ''}">${lim ? G.pct(sp / lim) : G.icon('plus', 18)}</b></button>`; }).join('')}</div>`;
    root.querySelector('#ms').appendChild(G.monthSwitch(key, (k) => { G.view.month = k; G.render(); }));
    G.$$('[data-c]', root).forEach((b) => (b.onclick = () => {
      const c = G.cat(b.dataset.c), cur = G.state.budgets[c.id] || 0;
      const s = G.sheet(`<h3 class="sheet-title">${c.icon} Limite para ${G.esc(c.name)}</h3>
        ${avg[c.id] ? `<p class="muted">Sua média nos últimos 3 meses: <b>${G.money(Math.round(avg[c.id]))}</b></p>` : ''}
        <label class="field"><span>Limite por mês</span><input id="bv" inputmode="decimal" value="${cur ? (cur / 100).toFixed(2).replace('.', ',') : ''}" placeholder="0,00"></label>
        <div class="row-btns">${cur ? '<button class="btn ghost danger-text" id="rm">Remover limite</button>' : ''}<button class="btn primary" id="ok">Salvar</button></div>`);
      setTimeout(() => s.el.querySelector('#bv').focus(), 250);
      s.el.querySelector('#ok').onclick = () => { const v = G.parseMoney(s.el.querySelector('#bv').value); if (v) G.state.budgets[c.id] = v; else delete G.state.budgets[c.id]; G.save(); G.render(); s.close(); };
      const rm = s.el.querySelector('#rm'); if (rm) rm.onclick = () => { delete G.state.budgets[c.id]; G.save(); G.render(); s.close(); };
    }));
    const au = root.querySelector('#auto');
    if (au) au.onclick = async () => {
      if (!(await G.confirm('Sugerir limites?', 'Cada categoria em que você gastou nos últimos 3 meses ganha um limite igual à média, arredondado para cima. Dá para ajustar depois.', { ok: 'Sugerir' }))) return;
      for (const [cid, v] of Object.entries(avg)) if (v >= 2000) G.state.budgets[cid] = Math.ceil(v / 5000) * 5000;
      G.save(); G.render(); G.toast('Limites sugeridos');
    };
  };

  // ======================= METAS =======================
  G.screens.goals = (root) => {
    const goals = G.state.goals;
    root.innerHTML = `<header class="topbar"><a href="#more" class="icon-btn">${G.icon('left')}</a><h1>Metas e caixinhas</h1><button class="btn sm primary" id="ng">${G.icon('plus', 16)} Nova</button></header>
      ${goals.length ? `<div class="acc-grid">${goals.map((g) => { const r = g.target ? g.saved / g.target : 0; const months = g.deadline ? Math.max(1, (G.parseDate(g.deadline) - new Date()) / (864e5 * 30.4)) : null; const per = months ? Math.ceil(Math.max(0, g.target - g.saved) / months) : null; return `<div class="goal card" style="--c:${g.color}">
        <div class="goal-top"><span class="goal-ic">${g.icon}</span><b>${G.esc(g.name)}</b><button class="icon-btn sm" data-ed="${g.id}">${G.icon('edit', 16)}</button></div>
        <div class="goal-ring">${G.donut([{ value: Math.min(g.saved, g.target), color: g.color, label: 'guardado' }, { value: Math.max(0, g.target - g.saved), color: 'transparent', label: 'falta' }], { size: 120, thickness: 12, center: G.pct(r), sub: '' })}</div>
        <div class="goal-num">${G.money(g.saved)} <small>de ${G.money(g.target)}</small></div>
        <small class="muted">${r >= 1 ? 'Meta alcançada! 🎉' : per ? `Guarde ${G.money(per)}/mês até ${G.shortDate(g.deadline)}/${g.deadline.slice(2, 4)}` : 'Sem prazo definido'}</small>
        <div class="row-btns"><button class="btn sm ghost" data-wd="${g.id}">${G.icon('minus', 16)} Retirar</button><button class="btn sm primary" data-dep="${g.id}">${G.icon('plus', 16)} Guardar</button></div></div>`; }).join('')}</div>`
        : `<div class="empty">${G.icon('piggy', 40)}<p>Crie uma caixinha para a reserva de emergência, a viagem ou o carro novo. O app mostra quanto guardar por mês para chegar no prazo.</p></div>`}`;
    root.querySelector('#ng').onclick = () => editGoal(null);
    G.$$('[data-ed]', root).forEach((b) => (b.onclick = () => editGoal(goals.find((g) => g.id === b.dataset.ed))));
    const move = (id, sign) => {
      const g = goals.find((x) => x.id === id);
      const s = G.sheet(`<h3 class="sheet-title">${sign > 0 ? 'Guardar em' : 'Retirar de'} ${G.esc(g.name)}</h3>
        <label class="field"><span>Valor</span><input id="v" inputmode="decimal" placeholder="0,00"></label>
        <label class="check"><input type="checkbox" id="mk" checked> Registrar como ${sign > 0 ? 'saída' : 'entrada'} numa conta</label><div id="ac"></div>
        ${G.investAccounts().length ? `<div id="invF"><div class="field-label">${sign > 0 ? 'Onde o dinheiro fica guardado' : 'De onde o dinheiro sai'}</div><div id="ic"></div>
          <p class="muted small" id="invTxt"></p></div>` : ''}
        <div class="row-btns"><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="ok">Confirmar</button></div>`);
      const hasInv = G.investAccounts().length > 0;
      // com contas de investimento: a conta de cima é a do dia a dia, e a de baixo é onde o dinheiro mora
      const liquidIds = G.liquidAccounts().map((a) => a.id);
      let accId = hasInv ? liquidIds[0] : (G.activeAccounts().find((a) => a.type !== 'credit') || {}).id;
      let invId = hasInv ? (G.investAccounts()[0] || {}).id : null;
      s.el.querySelector('#ac').appendChild(G.accountChips(accId, (id2) => (accId = id2), hasInv ? { types: ['checking', 'savings', 'cash', 'invest'], only: liquidIds } : { types: ['checking', 'savings', 'cash', 'invest'] }));
      if (hasInv) {
        const ic = G.accountChips(invId, (id2) => { invId = id2; paintInv(); }, { only: G.investAccounts().map((a) => a.id) });
        const none = G.h(`<button class="chip" data-id="">Nenhuma</button>`);
        ic.appendChild(none);
        none.onclick = () => { G.$$('.chip', ic).forEach((x) => x.classList.remove('on')); none.classList.add('on'); invId = null; paintInv(); };
        s.el.querySelector('#ic').appendChild(ic);
      }
      const paintInv = () => { const t = s.el.querySelector('#invTxt'); if (t) t.textContent = invId ? (sign > 0 ? 'Vira um aporte: transferência do dia a dia para o investimento. Não conta como despesa.' : 'Vira um resgate: transferência do investimento para o dia a dia. Não conta como receita.') : (sign > 0 ? 'Sem conta de investimento, sai como despesa da categoria Investimentos.' : 'Entra como receita na conta escolhida.'); };
      paintInv();
      setTimeout(() => s.el.querySelector('#v').focus(), 250);
      s.el.querySelector('#ok').onclick = () => {
        const v = G.parseMoney(s.el.querySelector('#v').value); if (!v) return;
        g.saved = Math.max(0, g.saved + sign * v);
        if (s.el.querySelector('#mk').checked && accId) {
          if (invId) G.addTx({ type: 'transfer', amount: v, date: G.today(), desc: `${sign > 0 ? 'Aporte' : 'Resgate'} · ${g.name}`, accountId: sign > 0 ? accId : invId, toAccountId: sign > 0 ? invId : accId, goalId: g.id });
          else G.addTx({ type: sign > 0 ? 'expense' : 'income', amount: v, date: G.today(), desc: `${sign > 0 ? 'Guardado em' : 'Retirado de'} ${g.name}`, categoryId: sign > 0 ? 'investir' : 'outras_receitas', accountId: accId, goalId: g.id });
        }
        G.save(); G.render(); s.close(); G.toast(sign > 0 ? 'Guardado!' : 'Retirado');
      };
    };
    G.$$('[data-dep]', root).forEach((b) => (b.onclick = () => move(b.dataset.dep, 1)));
    G.$$('[data-wd]', root).forEach((b) => (b.onclick = () => move(b.dataset.wd, -1)));
  };
  function editGoal(goal) {
    const g = goal ? { ...goal } : { id: 'g' + G.uid(), name: '', target: 0, saved: 0, deadline: '', icon: '🎯', color: '#0E7C66' };
    const icons = ['🎯', '🛟', '✈️', '🚗', '🏠', '🎓', '💍', '👶', '💻', '🏖️', '🩺', '🎁'];
    const s = G.sheet(`<h3 class="sheet-title">${goal ? 'Editar meta' : 'Nova meta'}</h3>
      <label class="field"><span>Nome</span><input id="gn" value="${G.esc(g.name)}" placeholder="Ex.: Reserva de emergência"></label>
      <div class="two"><label class="field"><span>Quanto quer juntar</span><input id="gt" inputmode="decimal" value="${g.target ? (g.target / 100).toFixed(2).replace('.', ',') : ''}"></label>
      <label class="field"><span>Já tem guardado</span><input id="gs" inputmode="decimal" value="${g.saved ? (g.saved / 100).toFixed(2).replace('.', ',') : ''}"></label></div>
      <label class="field"><span>Até quando (opcional)</span><input id="gd" type="date" value="${g.deadline}"></label>
      <div class="field"><span>Ícone</span><div class="emoji-grid">${icons.map((e) => `<button class="emoji ${e === g.icon ? 'on' : ''}">${e}</button>`).join('')}</div></div>
      <div class="field"><span>Cor</span><div class="color-grid">${G.PALETTE.map((p) => `<button class="color ${p === g.color ? 'on' : ''}" style="background:${p}" data-c="${p}"></button>`).join('')}</div></div>
      <p class="muted small">Dica: a reserva de emergência ideal cobre de 3 a 6 meses dos seus gastos fixos.</p>
      <div class="row-btns">${goal ? `<button class="btn ghost danger-text" id="del">${G.icon('trash', 18)} Apagar</button>` : ''}<button class="btn primary" id="ok">Salvar</button></div>`);
    G.$$('.emoji', s.el).forEach((b) => (b.onclick = () => { g.icon = b.textContent; G.$$('.emoji', s.el).forEach((x) => x.classList.toggle('on', x === b)); }));
    G.$$('.color', s.el).forEach((b) => (b.onclick = () => { g.color = b.dataset.c; G.$$('.color', s.el).forEach((x) => x.classList.toggle('on', x === b)); }));
    s.el.querySelector('#ok').onclick = () => {
      g.name = s.el.querySelector('#gn').value.trim(); g.target = G.parseMoney(s.el.querySelector('#gt').value);
      g.saved = G.parseMoney(s.el.querySelector('#gs').value); g.deadline = s.el.querySelector('#gd').value;
      if (!g.name || !g.target) { G.toast('Preencha nome e valor', { icon: 'alert' }); return; }
      if (goal) Object.assign(G.state.goals.find((x) => x.id === goal.id), g); else G.state.goals.push(g);
      G.save(); G.render(); s.close();
    };
    const d = s.el.querySelector('#del');
    if (d) d.onclick = () => { G.snapshot(); G.state.goals = G.state.goals.filter((x) => x.id !== goal.id); G.save(); G.render(); s.close(); G.toast('Meta apagada', { undo: true }); };
  }

  // ======================= CONTAS FIXAS =======================
  G.screens.recurring = (root) => {
    const rs = G.state.recurring;
    const exp = rs.filter((r) => r.type === 'expense' && !r.paused), inc = rs.filter((r) => r.type === 'income' && !r.paused);
    const mOut = G.sum(exp, G.monthlyEquivalent), mIn = G.sum(inc, G.monthlyEquivalent);
    const subs = G.detectSubscriptions(G.monthKey(G.today())).filter((x) => !rs.some((r) => G.norm(r.desc) === G.norm(x.desc)));
    const row = (r) => { const next = G.occurrences(r, G.today(), G.addMonths(G.monthKey(G.today()), 13) + '-28').find((d) => !(r.done || {})[d]); return `<button class="budget-item" data-r="${r.id}">${G.catBadge(G.cat(r.categoryId), 36)}
      <span class="tx-main"><span class="tx-title">${G.esc(r.desc)}${r.paused ? ' <span class="pill">pausada</span>' : ''}</span><span class="tx-sub">${({ monthly: 'Todo mês, dia ' + r.day, weekly: 'Toda semana', yearly: 'Todo ano' })[r.freq]}${next ? ' · próxima ' + G.shortDate(next) : ''}</span></span>
      <b class="${r.type === 'income' ? 'pos' : ''}">${G.money(r.amount)}</b></button>`; };
    root.innerHTML = `<header class="topbar"><a href="#more" class="icon-btn">${G.icon('left')}</a><h1>Contas fixas</h1><button class="btn sm primary" id="nr">${G.icon('plus', 16)} Nova</button></header>
      <div class="kpis two-col"><div class="kpi"><small>Entra todo mês</small><b class="pos">${G.money(mIn)}</b></div><div class="kpi"><small>Sai todo mês</small><b class="neg">${G.money(mOut)}</b><span class="muted small">${G.money(mOut * 12)} por ano</span></div></div>
      ${subs.length ? `<div class="card"><div class="card-head"><h2>${G.icon('sparkles', 18)} Encontrei gastos que se repetem</h2></div><p class="muted small">Transformar em conta fixa ajuda a prever o mês.</p>
        ${subs.map((x, i) => `<div class="pend-row">${G.catBadge(G.cat(x.categoryId), 32)}<div class="tx-main"><div class="tx-title">${G.esc(x.desc)}</div><div class="tx-sub">${G.money(x.amount)} por mês</div></div><button class="btn sm ghost" data-sub="${i}">Tornar fixa</button></div>`).join('')}</div>` : ''}
      ${inc.length ? `<div class="sec-label">Receitas</div><div class="card flush">${inc.map(row).join('')}</div>` : ''}
      <div class="sec-label">Despesas</div><div class="card flush">${exp.map(row).join('') || '<div class="empty small">Cadastre aluguel, internet, academia, streaming… Elas aparecem no Início para confirmar com um toque.</div>'}</div>
      ${rs.some((r) => r.paused) ? `<div class="sec-label">Pausadas</div><div class="card flush">${rs.filter((r) => r.paused).map(row).join('')}</div>` : ''}`;
    root.querySelector('#nr').onclick = () => editRecurring(null);
    G.$$('[data-r]', root).forEach((b) => (b.onclick = () => editRecurring(rs.find((r) => r.id === b.dataset.r))));
    G.$$('[data-sub]', root).forEach((b) => (b.onclick = () => { const x = subs[b.dataset.sub]; editRecurring(null, { desc: x.desc, amount: x.amount, categoryId: x.categoryId }); }));
  };
  G.editRecurring = (rec) => editRecurring(rec);
  function editRecurring(rec, preset = {}) {
    const r = rec ? { ...rec } : { id: G.uid(), type: 'expense', amount: 0, desc: '', categoryId: 'contas', accountId: (G.activeAccounts()[0] || {}).id, freq: 'monthly', day: Number(G.today().slice(8, 10)), start: G.today(), done: {}, ...preset };
    const s = G.sheet(`<h3 class="sheet-title">${rec ? 'Editar conta fixa' : 'Nova conta fixa'}</h3>
      <div class="seg wide" id="rt"><button data-t="expense">Despesa</button><button data-t="income">Receita</button></div>
      <label class="field"><span>Descrição</span><input id="rd" value="${G.esc(r.desc)}" placeholder="Ex.: Aluguel, Netflix, Salário"></label>
      <div class="two"><label class="field"><span>Valor</span><input id="ra" inputmode="decimal" value="${r.amount ? (r.amount / 100).toFixed(2).replace('.', ',') : ''}"></label>
      <label class="field"><span>Dia</span><input id="rday" type="number" min="1" max="31" value="${r.day}"></label></div>
      <div class="field"><span>Frequência</span><div class="chips" id="rf">${[['monthly', 'Mensal'], ['weekly', 'Semanal'], ['yearly', 'Anual']].map(([k, l]) => `<button class="chip ${r.freq === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div></div>
      <div class="field"><span>Categoria</span><div id="rc"></div></div>
      <div class="field"><span>Conta</span><div id="racc"></div></div>
      <div class="row-btns">${rec ? `<button class="btn ghost" id="pause">${r.paused ? 'Reativar' : 'Pausar'}</button><button class="btn ghost danger-text" id="del">${G.icon('trash', 18)}</button>` : ''}<button class="btn primary" id="ok">Salvar</button></div>`, { wide: true });
    const el = s.el;
    const paint = () => {
      G.$$('#rt button', el).forEach((b) => b.classList.toggle('on', b.dataset.t === r.type));
      const c = el.querySelector('#rc'); c.innerHTML = ''; c.appendChild(G.catGrid(r.type, r.categoryId, (id) => (r.categoryId = id), { compact: true }));
    };
    paint();
    G.$$('#rt button', el).forEach((b) => (b.onclick = () => { r.type = b.dataset.t; r.categoryId = r.type === 'income' ? 'salario' : 'contas'; paint(); }));
    G.$$('#rf .chip', el).forEach((b) => (b.onclick = () => { r.freq = b.dataset.f; G.$$('#rf .chip', el).forEach((x) => x.classList.toggle('on', x === b)); }));
    el.querySelector('#racc').appendChild(G.accountChips(r.accountId, (id) => (r.accountId = id)));
    el.querySelector('#rd').oninput = (e) => { const g = G.suggestCategory(e.target.value, r.type); if (g && !rec) { r.categoryId = g; paint(); } };
    el.querySelector('#ok').onclick = () => {
      r.desc = el.querySelector('#rd').value.trim(); r.amount = G.parseMoney(el.querySelector('#ra').value);
      r.day = Math.max(1, Math.min(31, Number(el.querySelector('#rday').value) || 1));
      if (!r.desc || !r.amount) { G.toast('Preencha descrição e valor', { icon: 'alert' }); return; }
      if (!rec) {
        // começa no próximo vencimento (ou hoje, se o dia já chegou neste mês e ainda não foi pago)
        const mk = G.monthKey(G.today());
        r.start = r.freq === 'weekly' ? G.today() : G.dateInMonth(mk, r.day) >= G.addDays(G.today(), -3) ? G.dateInMonth(mk, r.day) : G.dateInMonth(G.addMonths(mk, 1), r.day);
        G.state.recurring.push(r);
      } else Object.assign(G.state.recurring.find((x) => x.id === rec.id), r);
      G.save(); G.render(); s.close(); G.toast('Conta fixa salva');
    };
    if (rec) {
      el.querySelector('#pause').onclick = () => { G.state.recurring.find((x) => x.id === rec.id).paused = !rec.paused; G.save(); G.render(); s.close(); };
      el.querySelector('#del').onclick = () => { G.snapshot(); G.state.recurring = G.state.recurring.filter((x) => x.id !== rec.id); G.save(); G.render(); s.close(); G.toast('Conta fixa apagada (os lançamentos já feitos ficam)', { undo: true }); };
    }
  }

  // ======================= CATEGORIAS =======================
  G.screens.categories = (root) => {
    const sec = (kind, title) => `<div class="sec-label">${title}</div><div class="cat-list card flush">${G.cats(kind).map((c) => `<button class="budget-item" data-c="${c.id}">${G.catBadge(c, 36)}<span class="tx-main"><span class="tx-title">${G.esc(c.name)}</span></span>${G.icon('edit', 16, 'muted')}</button>`).join('')}
      <button class="budget-item" data-new="${kind}"><span class="cat-badge" style="--c:var(--brand);width:36px;height:36px">${G.icon('plus', 18)}</span><span class="tx-main"><span class="tx-title">Nova categoria</span></span></button></div>`;
    root.innerHTML = `<header class="topbar"><a href="#more" class="icon-btn">${G.icon('left')}</a><h1>Categorias</h1></header>
      <div class="two-sec">${sec('expense', 'Despesas')}${sec('income', 'Receitas')}</div>`;
    G.$$('[data-c]', root).forEach((b) => (b.onclick = () => G.editCategory(G.cat(b.dataset.c))));
    G.$$('[data-new]', root).forEach((b) => (b.onclick = () => G.editCategory(null, b.dataset.new)));
  };

  // ======================= IMPORTAR EXTRATO =======================
  G.screens.import = (root) => {
    const hasKey = !!G.state.settings.geminiKey;
    root.innerHTML = `<header class="topbar"><a href="#more" class="icon-btn">${G.icon('left')}</a><h1>Importar extrato</h1></header>
      <div class="card"><p>Envie o extrato do banco como ele veio: <b>PDF</b> (ou fotos das páginas), <b>OFX</b> ou <b>CSV</b>. O Grana separa cada lançamento, classifica sozinho e ignora o que já foi lançado. Você revisa antes de importar.</p>
        <div class="scan-actions imp-actions">
          ${hasKey ? `<label class="btn primary big">${G.icon('file', 20)} Extrato em PDF ou foto<input type="file" accept="application/pdf,image/*" multiple hidden id="impAi"></label>` : ''}
          <label class="btn ${hasKey ? 'ghost' : 'primary'} big">${G.icon('upload', 20)} Arquivo OFX ou CSV<input type="file" accept=".ofx,.csv,.txt,.qfx" hidden id="imp"></label>
        </div>
        ${hasKey ? '<p class="muted small">PDF: a IA lê todas as páginas e confere a soma com o saldo do extrato. Fotos: dá para escolher todas as páginas de uma vez.</p>'
          : `<div class="engine-note">${G.icon('info', 18)}<span>Para ler extrato em <b>PDF ou foto</b>, ative a IA grátis em <a href="#" id="impKey">Ajustes → Leitura inteligente</a>. OFX e CSV funcionam sem IA.</span></div>`}
        <p class="muted small">Fatura de <b>cartão</b>: escolha o cartão na próxima tela e o arquivo é <b>conferido</b> contra a fatura (a do banco vale), em vez de lançado por cima.</p></div>
      ${importsHtml()}`;
    const kk = root.querySelector('#impKey');
    if (kk) kk.onclick = (e) => { e.preventDefault(); G.go('settings'); setTimeout(() => G.openAiSetup(), 300); };
    const ai = root.querySelector('#impAi');
    if (ai) ai.onchange = (e) => { const files = [...e.target.files]; e.target.value = ''; if (files.length) readStatementAi(files); };
    G.$$('[data-delimp]', root).forEach((b) => (b.onclick = async () => {
      const g = importBatches().find((x) => x.id === b.dataset.delimp);
      if (!g || !(await G.confirm('Apagar esta importação?', `Saem os <b>${g.list.length} lançamentos</b> importados em ${G.shortDate(g.day)} na conta ${G.esc(G.acc(g.accountId).name)} (${G.money(g.total, { force: true })}). O que você lançou à mão não é tocado.`, { ok: 'Apagar', danger: true }))) return;
      G.snapshot();
      const ids = new Set(g.list.map((t) => t.id));
      G.state.tx = G.state.tx.filter((t) => !ids.has(t.id));
      G.save(); G.render(); G.toast(`${ids.size} lançamentos importados apagados`, { undo: true });
    }));
    root.querySelector('#imp').onchange = async (e) => {
      const file = e.target.files[0]; if (!file) return;
      const buf = await file.arrayBuffer();
      let text = new TextDecoder('utf-8').decode(buf);
      if (text.includes('�')) text = new TextDecoder('windows-1252').decode(buf);
      const rows = /<OFX>|OFXHEADER/i.test(text) ? parseOFX(text) : parseCSV(text);
      if (!rows.length) { G.toast('Não encontrei lançamentos nesse arquivo', { icon: 'alert' }); return; }
      reviewImport(rows);
    };
  };
  // ---------- extrato em PDF ou foto: a IA lê, o Grana confere a soma com o saldo do próprio extrato ----------
  function statementPrompt() {
    return `Você lê EXTRATOS BANCÁRIOS (conta corrente, poupança, conta digital) e FATURAS DE CARTÃO DE CRÉDITO do Brasil. Leia o documento (PDF ou fotos das páginas) e devolva SOMENTE um JSON válido.
Hoje é ${G.today()}.

Formato:
{
 "docType": "conta" ou "cartao",
 "bank": "nome do banco",
 "openingBalance": saldo no início do período (SALDO ANTERIOR) em reais, ou null,
 "closingBalance": saldo no fim do período (SALDO FINAL / saldo do último dia) em reais, ou null,
 "total": só para fatura de cartão: o total a pagar desta fatura em reais, ou null,
 "items": [ { "date": "AAAA-MM-DD", "desc": "descrição como aparece no extrato", "amount": valor em reais COM SINAL } ]
}
Regras:
- Liste TODOS os lançamentos de TODAS as páginas, na ordem do documento.
- amount: NEGATIVO para saída (débito, compra, pagamento, Pix enviado, TED/DOC enviado, saque, tarifa, "D", valor com "-"), POSITIVO para entrada (crédito, salário, Pix recebido, depósito, estorno, rendimento, "C").
- Fatura de cartão: compra, parcela, anuidade, IOF e juros NEGATIVOS; estorno, crédito e pagamento da fatura anterior POSITIVOS.
- NÃO inclua linhas de saldo (SALDO ANTERIOR, SALDO DO DIA, SALDO FINAL, SALDO DISPONÍVEL, S A L D O), totais, subtotais, resumos, limites, rendimento projetado, lançamentos futuros ou agendados, próximas faturas.
- Uma linha por lançamento. Se o mesmo valor aparecer duas vezes como dois lançamentos, devolva os dois.
- Se o documento mostra só dia e mês, deduza o ano pelo período do extrato.
- desc: sem o número do documento/autenticação, mas mantenha nome da pessoa ou estabelecimento (ex.: "Pix enviado Maria Silva").
- Valores em número com ponto decimal (12.5), nunca texto. Não invente linhas.
- CONFIRA antes de responder: saldo anterior + soma dos amounts = saldo final. Se não bater, volte às páginas e procure o que faltou.`;
  }
  function statementMissing(found, diff) {
    const list = found.map((x) => `${x.date} | ${x.desc} | ${(x.amount / 100).toFixed(2)}`).join('\n');
    return statementPrompt() + `

ATENÇÃO — SEGUNDA LEITURA. Numa primeira leitura destes mesmos arquivos foram encontrados os lançamentos abaixo, mas a soma não fecha com os saldos do documento: faltam R$ ${(diff / 100).toFixed(2)} (positivo = falta entrada, negativo = falta saída).
Releia TODAS as páginas e devolva no mesmo formato SOMENTE os lançamentos que NÃO estão nesta lista (se houver dois iguais no documento e só um na lista, devolva o outro). Inclua também "explain": uma frase curta em português dizendo o que explica a diferença.
Lista já encontrada:
${list}`;
  }
  async function readStatementAi(files) {
    const busy = G.sheet(`<div class="scan-busy"><div class="scan-anim">${G.icon('scan', 46)}<i></i></div>
      <h3 class="sheet-title" id="isT">Lendo o extrato…</h3><p class="muted" id="isS">Separando cada lançamento de todas as páginas. Leva alguns segundos.</p></div>`);
    const msg = (t, sub) => { const x = busy.el.querySelector('#isT'), y = busy.el.querySelector('#isS'); if (x) x.textContent = t; if (y) y.textContent = sub; };
    try {
      const parts = [];
      for (const f of files) {
        if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) parts.push({ mime: 'application/pdf', data: await G.fileToBase64(f) });
        else parts.push({ mime: 'image/jpeg', data: (await G.shrinkImage(f, 2000)).base64 });
      }
      const r = await G.geminiJSON(statementPrompt(), parts);
      const cents = (v) => (v == null || v === '' ? null : typeof v === 'number' ? Math.round(v * 100) : G.parseMoney(String(v)));
      const norm = (list) => (list || []).map((x) => ({ date: /^\d{4}-\d{2}-\d{2}$/.test(x.date || '') ? x.date : null, desc: String(x.desc || 'Lançamento').replace(/\s+/g, ' ').trim(), amount: cents(x.amount) || 0 }))
        // linha de saldo que escapou não é lançamento
        .filter((x) => x.date && x.amount && !/^s\s?a\s?l\s?d\s?o\b/i.test(G.norm(x.desc)));
      const card = r.docType === 'cartao';
      const items = norm(r.items);
      const open = cents(r.openingBalance), close = cents(r.closingBalance), total = cents(r.total);
      // o que ainda falta para a soma fechar com o próprio documento (null = o documento não dá como conferir)
      const gap = () => {
        if (!card && open != null && close != null) return close - open - G.sum(items, (x) => x.amount);
        if (card && total) {
          const pay = (x) => x.amount > 0 && /pagamento|pgto|pagto|pag\.? fatura/i.test(G.norm(x.desc));
          return Math.abs(total) - (-G.sum(items.filter((x) => !pay(x)), (x) => x.amount));
        }
        return null;
      };
      let explain = null, passes = 1;
      for (let i = 0; i < 2 && gap() != null && Math.abs(gap()) > 100; i++) {
        msg('Conferindo a leitura…', `A soma das linhas ainda não fecha com o ${card ? 'total da fatura' : 'saldo do extrato'} (faltam ${G.money(gap(), { force: true })}). Relendo para achar o que faltou.`);
        let r2;
        try { r2 = await G.geminiJSON(statementMissing(items, gap()), parts); } catch (e) { break; }
        passes++;
        if (r2.explain) explain = String(r2.explain);
        // a releitura às vezes devolve linhas que já estavam na lista: só entra o que é novo
        const sig = (x) => x.date + '|' + x.amount + '|' + G.norm(x.desc);
        const seen = new Set(items.map(sig));
        const more = norm(r2.items).filter((x) => !seen.has(sig(x)));
        if (!more.length) break;
        items.push(...more);
      }
      busy.close();
      if (!items.length) throw new Error('Não encontrei lançamentos nesse documento. Confira se é o extrato da conta ou a fatura do cartão.');
      items.sort((a, b) => a.date.localeCompare(b.date));
      const rows = items.map((x) => ({ date: x.date, amount: x.amount, desc: x.desc }));
      if (card && total) rows.total = Math.abs(total);
      rows.ai = { card, bank: r.bank || '', open, close, gap: gap(), explain, passes };
      reviewImport(rows);
    } catch (e) {
      console.error(e);
      busy.close();
      G.sheet(`<div class="center"><div class="big-ic warn">${G.icon('alert', 36)}</div><h3 class="sheet-title">Não consegui ler o extrato</h3><p class="muted">${G.esc(e.message || String(e))}</p>
        <div class="row-btns"><button class="btn primary" data-close>Fechar</button></div></div>`);
    }
  }

  // importações já feitas: um lote por conta e momento (as antigas não têm lote — junta o que entrou no mesmo minuto)
  function importBatches() {
    const m = {};
    for (const t of G.state.tx) {
      if (t.source !== 'import') continue;
      const id = t.importBatch || t.accountId + ':' + Math.floor((t.createdAt || 0) / 60000);
      const g = m[id] || (m[id] = { id, accountId: t.accountId, at: t.createdAt || 0, list: [], total: 0 });
      g.list.push(t); g.total += t.type === 'income' ? t.amount : -t.amount;
    }
    return Object.values(m).map((g) => ({ ...g, day: new Date(g.at).toISOString().slice(0, 10) })).sort((a, b) => b.at - a.at);
  }
  function importsHtml() {
    const bs = importBatches().slice(0, 8);
    if (!bs.length) return '';
    return `<div class="sec-label">Importações feitas</div><div class="card flush">${bs.map((g) => `<div class="item-row">${G.accBadge(G.acc(g.accountId), 32)}
      <div class="item-main"><span class="tx-title">${G.esc(G.acc(g.accountId).name)} · ${g.list.length} lançamentos</span><small>importados em ${G.shortDate(g.day)} · saldo ${G.money(g.total, { force: true })}</small></div>
      <button class="btn sm ghost danger-text" data-delimp="${g.id}">${G.icon('trash', 16)} Apagar</button></div>`).join('')}</div>
      <p class="hint">${G.icon('info', 14)} Se uma importação bagunçou uma conta, apague o lote aqui. Só saem os lançamentos daquele arquivo.</p>`;
  }
  G.parseOFX = (text) => parseOFX(text);
  G.parseCSV = (text) => parseCSV(text);
  function parseOFX(text) {
    const out = [];
    // o total da fatura: no OFX de cartão é o saldo do extrato (LEDGERBAL/BALAMT)
    const bal = text.match(/<LEDGERBAL>[\s\S]*?<BALAMT>([^<\r\n]*)/i);
    if (bal) out.total = Math.abs(G.parseMoney(bal[1]));
    const blocks = text.split(/<STMTTRN>/i).slice(1);
    for (const b of blocks) {
      const tag = (t) => { const m = b.match(new RegExp('<' + t + '>([^<\\r\\n]*)', 'i')); return m ? m[1].trim() : ''; };
      const raw = tag('TRNAMT'), d = tag('DTPOSTED');
      if (!d || !/\d/.test(raw)) continue;
      out.push({ date: d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6, 8), amount: Math.abs(G.parseMoney(raw)) * (raw.includes('-') ? -1 : 1), desc: (tag('MEMO') || tag('NAME') || 'Lançamento').replace(/\s+/g, ' '), fitid: tag('FITID') });
    }
    return out;
  }
  function parseCSV(text) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) return [];
    const sep = (lines[0].match(/;/g) || []).length >= (lines[0].match(/,/g) || []).length ? ';' : ',';
    const split = (l) => { const out = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map((x) => x.trim()); };
    const head = split(lines[0]).map((h) => G.norm(h));
    const find = (re) => head.findIndex((h) => re.test(h));
    let di = find(/data|date/), ti = find(/descri|historico|lancamento|title|memo|estabelecimento/);
    let vi = head.findIndex((h) => /valor|amount|quantia|montante/.test(h) && /r\$|brl|reais/.test(h));
    if (vi < 0) vi = head.findIndex((h) => /valor|amount|quantia|montante/.test(h) && !/us\$|usd|dolar|dólar|moeda/.test(h));
    if (vi < 0) vi = find(/valor|amount|quantia|montante/);
    const start = di >= 0 ? 1 : 0;
    if (di < 0) { di = 0; vi = 2; ti = 1; }
    const out = [];
    for (const l of lines.slice(start)) {
      const c = split(l);
      const ds = c[di] || '';
      let date = null;
      let m = ds.match(/(\d{2})\/(\d{2})\/(\d{2,4})/);
      if (m) date = (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + m[2] + '-' + m[1];
      else if ((m = ds.match(/(\d{4})-(\d{2})-(\d{2})/))) date = m[0];
      const raw = (c[vi] || '').replace(/R\$\s?/, '');
      // "1.234,56" (BR), "1,234.56" ou "1234.56" (exportação em inglês)
      const amount = Math.abs(G.parseMoney(raw)) * (raw.includes('-') ? -1 : 1);
      const desc0 = G.norm(c[ti] || '');
      // a linha de total/saldo do arquivo não é um lançamento: guarda como total
      if (/^(total|saldo|valor total)( da fatura| a pagar| atual| final)?$/.test(desc0.trim())) { if (/total/.test(desc0)) out.total = Math.abs(amount); continue; }
      if (!date || !amount || isNaN(amount)) continue;
      out.push({ date, amount, desc: (c[ti] || 'Lançamento').replace(/\s+/g, ' ') });
    }
    return out;
  }
  function reviewImport(rows) {
    // conta já escolhida (veio de "Importar extrato" numa conta do Início) ou a que combina com o banco lido pela IA
    const ai = rows.ai, accs = G.activeAccounts();
    const byBank = ai && ai.bank ? accs.filter((a) => (a.type === 'credit') === ai.card && G.norm(a.name).split(/\s+/).some((w) => w.length >= 3 && G.norm(ai.bank).includes(w))) : [];
    let accountId = (G.view.importAcc && G.acc(G.view.importAcc) ? G.view.importAcc : null)
      || (byBank[0] || {}).id || (ai ? (accs.find((a) => (a.type === 'credit') === ai.card) || {}).id : null) || (accs[0] || {}).id;
    G.view.importAcc = null;
    const aiLine = !ai ? '' : `<div class="imp-read ${ai.gap != null && Math.abs(ai.gap) > 100 ? 'off' : ''}">${G.icon(ai.gap != null && Math.abs(ai.gap) <= 100 ? 'check' : 'info', 16)}<span>
      A IA leu <b>${rows.length} lançamento${rows.length === 1 ? "" : "s"}</b>${ai.bank ? ` do ${G.esc(ai.bank)}` : ''}${ai.passes > 1 ? ` (releu ${ai.passes - 1}x para conferir)` : ''}.
      ${ai.card ? (rows.total ? ` Total da fatura: <b>${G.money(rows.total)}</b>.` : '')
        : ai.open != null && ai.close != null ? ` Saldo de ${G.money(ai.open)} para ${G.money(ai.close)}.` : ''}
      ${ai.gap == null ? ' O documento não mostra saldo para conferir a soma — revise as linhas.' : Math.abs(ai.gap) <= 100 ? ' <b>A soma confere com o documento.</b>' : ` <b>A soma não fecha: diferença de ${G.money(Math.abs(ai.gap))}</b> (${ai.gap > 0 ? (ai.card ? 'faltam compras' : 'falta entrada') : (ai.card ? 'sobram compras' : 'falta saída')}). Confira no PDF o que ficou de fora ou veio a mais.`}
      ${ai.explain ? `<br><small>A IA diz: ${G.esc(ai.explain)}</small>` : ''}</span></div>`;
    let invert = false;
    const existing = new Set(G.state.tx.map((t) => t.fitid).filter(Boolean));
    // já lançado = mesmo valor e mesmo tipo na mesma conta, até 3 dias de diferença, qualquer nome (quem lança à mão
    // não escreve como o banco). Cada lançamento do Grana só "cobre" uma linha do arquivo.
    let claimed = new Set();
    const dupKey = (r, acc) => {
      const t = G.state.tx.find((x) => !claimed.has(x.id) && x.accountId === acc && x.amount === Math.abs(r.amount) && (x.type === 'expense') === (r.amount < 0) && x.type !== 'transfer'
        && Math.abs((G.parseDate(x.date) - G.parseDate(r.date)) / 864e5) <= 3);
      if (t) claimed.add(t.id);
      return !!t;
    };
    const s = G.sheet(`<div class="add-head"><button class="icon-btn" data-close>${G.icon('x')}</button><h3 class="sheet-title" style="margin:0">${rows.length} lançamentos no arquivo</h3><span style="width:40px"></span></div>
      <div class="sec-label">Para qual conta?</div><div id="ia"></div>
      <label class="check"><input type="checkbox" id="inv"> Os sinais estão trocados (compras aparecem positivas — comum em CSV de fatura de cartão)</label>
      <div id="isum"></div><div class="card flush" id="ilist"></div>
      <div class="add-foot"><button class="btn primary big" id="iok">Importar</button></div>`, { wide: true, full: true });
    const el = s.el;
    let prepared = [];
    const paint = () => {
      const acc = G.acc(accountId);
      claimed = new Set();
      el.querySelector('#inv').closest('label').classList.toggle('hidden', acc.type === 'credit' || !!ai);
      el.querySelector('#iok').textContent = acc.type === 'credit' ? 'Conferir com a fatura' : 'Importar';
      if (acc.type === 'credit') {
        // cartão não se importa por cima: pagamento viraria crédito e o que já foi lançado com outro nome, repetido
        el.querySelector('#isum').innerHTML = aiLine + `<div class="info-box">${G.icon('card', 18)}<span><b>Fatura de cartão é conferida, não importada.</b> O Grana compara o arquivo com a fatura do ${G.esc(acc.name)}: lança o que falta, corrige valores, tira o que não está no banco e ignora o pagamento da fatura anterior. Você revisa antes de aplicar.</span></div>`;
        el.querySelector('#ilist').innerHTML = '';
        return;
      }
      prepared = rows.map((r) => {
        const amt = invert || acc.type === 'credit' && rows.filter((x) => x.amount > 0).length > rows.length / 2 ? -r.amount : r.amount;
        const type = amt < 0 ? 'expense' : 'income';
        const dup = (r.fitid && existing.has(r.fitid)) || dupKey({ ...r, amount: amt }, accountId);
        return { ...r, amt, type, categoryId: G.suggestCategory(r.desc, type) || (type === 'income' ? 'outras_receitas' : 'outros'), dup, on: !dup };
      });
      draw();
    };
    const draw = () => {
      const on = prepared.filter((p) => p.on);
      el.querySelector('#isum').innerHTML = aiLine + `<p class="muted small">${on.length} para importar · ${prepared.filter((p) => p.dup).length} já existiam (desmarcados) · toque na categoria para trocar.</p>`;
      el.querySelector('#ilist').innerHTML = prepared.map((p, i) => `<div class="item-row ${p.on ? '' : 'off'}"><input type="checkbox" data-on="${i}" ${p.on ? 'checked' : ''}>
        <button class="item-cat" data-cat="${i}">${G.catBadge(G.cat(p.categoryId), 32)}</button>
        <div class="item-main"><span class="tx-title">${G.esc(p.desc)}</span><small>${G.shortDate(p.date)} · ${G.esc(G.cat(p.categoryId).name)}${p.dup ? ' · <b>já lançado?</b>' : ''}</small></div>
        <b class="${p.type === 'income' ? 'pos' : 'neg'}">${G.money(Math.abs(p.amt), { force: true })}</b></div>`).join('');
      G.$$('[data-on]', el).forEach((c) => (c.onchange = () => { prepared[c.dataset.on].on = c.checked; draw(); }));
      G.$$('[data-cat]', el).forEach((b) => (b.onclick = () => { const p = prepared[b.dataset.cat]; G.pickCat(p.type, p.categoryId, (id) => {
        // mesma descrição recebe a mesma categoria na lista inteira
        prepared.forEach((x) => { if (G.norm(x.desc) === G.norm(p.desc) && x.type === p.type) x.categoryId = id; }); draw(); }); }));
    };
    el.querySelector('#ia').appendChild(G.accountChips(accountId, (id) => { accountId = id; paint(); }));
    el.querySelector('#inv').onchange = (e) => { invert = e.target.checked; paint(); };
    paint();
    el.querySelector('#iok').onclick = () => {
      if (G.acc(accountId).type === 'credit') { s.close(); setTimeout(() => G.openAuditRows(accountId, rows), 220); return; }
      const on = prepared.filter((p) => p.on), batch = G.uid();
      on.forEach((p) => G.addTx({ type: p.type, amount: Math.abs(p.amt), date: p.date, desc: p.desc, categoryId: p.categoryId, accountId, source: 'import', fitid: p.fitid, importBatch: batch }));
      G.save(); G.render(); s.close(); G.toast(`${on.length} lançamentos importados`);
      G.go('tx');
    };
  }

  // ======================= AJUSTES =======================
  G.screens.settings = (root) => {
    const st = G.state.settings;
    const lb = st.lastBackup ? new Date(st.lastBackup).toLocaleDateString('pt-BR') : 'nunca';
    root.innerHTML = `<header class="topbar"><a href="#more" class="icon-btn">${G.icon('left')}</a><h1>Ajustes</h1></header>
      <div class="settings">
      <section class="card"><div class="card-head"><h2>${G.icon('sparkles', 18)} Leitura inteligente</h2><span class="pill ${st.geminiKey ? 'ai' : ''}">${st.geminiKey ? 'IA ativada' : 'leitor básico'}</span></div>
        <p class="muted small">Com a IA do Google (grátis), o app lê notas de mercado item por item, contracheques, NF-e, boletos e PDFs, e classifica tudo. Sem ela, usa um leitor básico no próprio aparelho.</p>
        <button class="btn ${st.geminiKey ? 'ghost' : 'primary'} wide-btn" id="ai">${st.geminiKey ? 'Trocar ou remover a chave' : 'Ativar leitura com IA (grátis)'}</button></section>

      <section class="card"><div class="card-head"><h2>${G.icon('lock', 18)} Seus dados</h2></div>
        <p class="muted small">Tudo fica guardado só neste aparelho — nada vai para servidor. Por isso, faça cópias de segurança. Último backup: <b>${lb}</b>.</p>
        <div class="row-btns wrap"><button class="btn primary" id="bk">${G.icon('download', 18)} Fazer backup</button><label class="btn ghost">${G.icon('upload', 18)} Restaurar backup<input type="file" accept=".json,application/json" hidden id="rs"></label></div>
        <p class="muted small">Para usar no celular <b>e</b> no tablet: faça o backup num, envie o arquivo para você mesmo (WhatsApp, e-mail, Drive) e restaure no outro.</p>
        <button class="btn ghost wide-btn" id="csv">${G.icon('file', 18)} Exportar planilha (CSV)</button></section>

      <section class="card"><div class="card-head"><h2>Preferências</h2></div>
        <label class="field"><span>Seu nome</span><input id="nm" value="${G.esc(st.name)}" placeholder="Para a saudação"></label>
        <div class="field"><span>Tema</span><div class="seg wide" id="th">${[['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']].map(([k, l]) => `<button data-t="${k}" class="${st.theme === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <label class="check"><input type="checkbox" id="hv" ${st.hideValues ? 'checked' : ''}> Esconder valores ao abrir (privacidade em público)</label></section>

      <section class="card"><div class="card-head"><h2>${G.icon('repeat', 18)} Atualização</h2><span class="pill">versão ${G.VERSION}</span></div>
        <p class="muted small">O app procura versões novas sozinho quando você o abre com internet e mostra um aviso para atualizar. Seus lançamentos não são apagados ao atualizar.</p>
        <button class="btn ghost wide-btn" id="upd">${G.icon('repeat', 18)} Procurar atualização</button></section>
      <section class="card"><div class="card-head"><h2>Zona de perigo</h2></div>
        <button class="btn ghost danger-text wide-btn" id="demo">Carregar dados de exemplo</button>
        <button class="btn ghost danger-text wide-btn" id="wipe">${G.icon('trash', 18)} Apagar todos os dados</button></section>
      <p class="muted small center">Grana · versão ${G.VERSION}</p></div>`;
    root.querySelector('#ai').onclick = () => G.openAiSetup();
    root.querySelector('#upd').onclick = () => G.checkUpdate({ manual: true });
    root.querySelector('#bk').onclick = doBackup;
    root.querySelector('#rs').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      if (!(await G.confirm('Restaurar backup?', 'Os dados atuais deste aparelho serão substituídos pelos do arquivo.', { ok: 'Restaurar', danger: true }))) return;
      try { G.importBackup(await f.text()); G.applyTheme(); G.render(); G.toast('Backup restaurado'); } catch (er) { G.toast(er.message, { icon: 'alert' }); }
    };
    root.querySelector('#csv').onclick = exportCSV;
    root.querySelector('#nm').onchange = (e) => { st.name = e.target.value.trim(); G.save(); };
    G.$$('#th button', root).forEach((b) => (b.onclick = () => { st.theme = b.dataset.t; G.save(); G.applyTheme(); G.render(); }));
    root.querySelector('#hv').onchange = (e) => { st.hideValues = e.target.checked; G.save(); };
    root.querySelector('#demo').onclick = async () => { if (await G.confirm('Carregar exemplo?', 'Substitui os dados atuais por 3 meses de lançamentos fictícios, para você explorar o app. Faça backup antes se já tiver dados.', { ok: 'Carregar', danger: true })) { G.loadDemo(); G.render(); G.toast('Exemplo carregado'); G.go('home'); } };
    root.querySelector('#wipe').onclick = async () => {
      if (!(await G.confirm('Apagar tudo?', 'Todos os lançamentos, contas, metas e ajustes deste aparelho serão apagados. Não dá para desfazer.', { ok: 'Apagar tudo', danger: true }))) return;
      const key = st.geminiKey; G.state = G.freshState(); G.state.settings.geminiKey = key; G.state.settings.onboarded = true; G.save(); G.go('home'); G.toast('Dados apagados');
    };
  };

  async function doBackup() {
    const data = G.exportBackup();
    const name = `grana-backup-${G.today()}.json`;
    const file = new File([data], name, { type: 'application/json' });
    G.state.settings.lastBackup = Date.now(); G.save();
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Backup do Grana' }); G.render(); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    G.toast('Backup salvo em Downloads'); G.render();
  }
  function exportCSV() {
    const q = (s) => '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"';
    const rows = [['Data', 'Tipo', 'Descrição', 'Categoria', 'Conta', 'Valor', 'Observação'].map(q).join(';')];
    for (const t of G.state.tx.slice().sort((a, b) => a.date.localeCompare(b.date))) {
      const v = ((t.type === 'expense' ? -t.amount : t.amount) / 100).toFixed(2).replace('.', ',');
      const cat = t.type === 'transfer' ? 'Transferência → ' + G.acc(t.toAccountId).name : t.splits ? t.splits.map((s) => G.cat(s.categoryId).name).join(' + ') : G.cat(t.categoryId).name;
      rows.push([G.shortDate(t.date) + '/' + t.date.slice(0, 4), { expense: 'Despesa', income: 'Receita', transfer: 'Transferência' }[t.type], t.desc, cat, G.acc(t.accountId).name, v, t.notes].map(q).join(';'));
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + rows.join('\n')], { type: 'text/csv' })); a.download = `grana-${G.today()}.csv`; a.click();
    G.toast('Planilha exportada');
  }

  G.openAiSetup = () => {
    const st = G.state.settings;
    const s = G.sheet(`<h3 class="sheet-title">${G.icon('sparkles', 20)} Leitura com IA — grátis</h3>
      <ol class="steps">
        <li>Abra <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener"><b>aistudio.google.com/apikey</b></a> e entre com sua conta Google.</li>
        <li>Toque em <b>Create API key</b> (Criar chave de API) e copie a chave.</li>
        <li>Cole aqui embaixo e toque em <b>Testar e salvar</b>.</li>
      </ol>
      <label class="field"><span>Chave da API do Google AI</span><input id="k" value="${G.esc(st.geminiKey)}" placeholder="AIza..." autocomplete="off" spellcheck="false"></label>
      <div class="err-box hidden" id="kErr">${G.icon('alert', 18)}<span></span></div>
      <div class="info-box">${G.icon('info', 18)}<span>O plano gratuito do Google não cobra nada e não pede cartão — dá para ler dezenas de notas por dia. A chave fica só neste aparelho e não vai no backup. A imagem do documento é enviada ao Google apenas para ser lida; no plano gratuito o Google pode usar esse conteúdo para melhorar os serviços dele. Se preferir total privacidade, use o leitor básico.</span></div>
      <div class="row-btns">${st.geminiKey ? '<button class="btn ghost danger-text" id="rm">Remover chave</button>' : '<button class="btn ghost" data-close>Agora não</button>'}<button class="btn primary" id="ok">Testar e salvar</button></div>`);
    const errBox = s.el.querySelector('#kErr');
    s.el.querySelector('#k').oninput = () => errBox.classList.add('hidden');
    s.el.querySelector('#ok').onclick = async () => {
      const raw = s.el.querySelector('#k').value;
      if (!G.cleanKey(raw)) return;
      const b = s.el.querySelector('#ok'); b.disabled = true; b.textContent = 'Testando…';
      errBox.classList.add('hidden');
      try {
        const r = await G.testGeminiKey(raw);
        st.geminiKey = r.key; st.aiModel = r.model; G.save(); s.close(); G.render();
        G.toast(r.warn || 'IA ativada! Já pode ler notas', { icon: r.warn ? 'alert' : 'sparkles' });
      } catch (e) {
        b.disabled = false; b.textContent = 'Testar de novo';
        // o motivo fica escrito na tela (o aviso rápido sumia antes de dar para ler)
        errBox.querySelector('span').innerHTML = '<b>A chave não funcionou.</b> ' + G.esc(e.message);
        errBox.classList.remove('hidden');
      }
    };
    const rm = s.el.querySelector('#rm'); if (rm) rm.onclick = () => { st.geminiKey = ''; G.save(); s.close(); G.render(); G.toast('Chave removida'); };
  };
})(window.G);
