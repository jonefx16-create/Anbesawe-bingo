'use strict';

const NOTICE_KINDS = {
    commission: { kind: 'commission', code: 'COMMISSION', emoji: '💸', label: 'Commission income' },
    deposit_pending: { kind: 'deposit_pending', code: 'DEPOSIT PENDING', emoji: '⏳', label: 'Deposit pending' },
    deposit_approved: { kind: 'deposit_approved', code: 'DEPOSIT APPROVED', emoji: '✅', label: 'Deposit approved' },
    win_topup: { kind: 'win_topup', code: 'WIN TOP UP', emoji: '🏆', label: 'Win top up' },
    withdrawal: { kind: 'withdrawal', code: 'WITHDRAWAL', emoji: '📤', label: 'Withdrawal request' },
    text_change: { kind: 'text_change', code: 'TEXT CHANGE', emoji: '✏️', label: 'Text change request' },
    manual_help: { kind: 'manual_help', code: 'MANUAL HELP', emoji: '🛟', label: 'Manual assistance' },
    support: { kind: 'support', code: 'SUPPORT', emoji: '💬', label: 'Support message' }
};

const SUPPORT_KINDS = ['text_change', 'manual_help', 'support'];
const PROCESSING_MESSAGE = 'rewards are being processed';

function jsLiteral(value) {
    return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

function escapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function supportKind(raw) {
    const key = String(raw || '');
    return SUPPORT_KINDS.indexOf(key) === -1 ? '' : key;
}

function formatNotice(kind, bodyHtml) {
    const meta = NOTICE_KINDS[kind] || NOTICE_KINDS.support;
    const body = bodyHtml == null ? '' : String(bodyHtml);
    const html = meta.emoji + ' <b>' + meta.label + '</b>\n<code>' + meta.code + '</code>' + (body ? '\n\n' + body : '');
    return { kind: meta.kind, code: meta.code, label: meta.label, emoji: meta.emoji, html: html };
}

function systemNoticesOnly(rows) {
    return (rows || []).filter((row) => {
        if (!row || row.source !== 'system') return false;
        return !!NOTICE_KINDS[row.kind];
    }).map((row) => ({
        kind: row.kind,
        code: NOTICE_KINDS[row.kind].code,
        label: NOTICE_KINDS[row.kind].label,
        emoji: NOTICE_KINDS[row.kind].emoji,
        title: row.title || NOTICE_KINDS[row.kind].label,
        body: row.body || '',
        date: row.date || null
    }));
}

function supportChooserText() {
    return '🛟 <b>Support</b>\n\nChoose one type. Each request is sent as its own alert so a text change, manual help, and a support message stay separate.\n\n<code>TEXT CHANGE</code> · change the text inside\n<code>MANUAL HELP</code> · ask a person to help\n<code>SUPPORT</code> · any other message';
}

function supportChooserKeyboard() {
    return [
        [{ text: '✏️ Change the text', callback_data: 'support_kind_text_change' }],
        [{ text: '🛟 Manual assistance', callback_data: 'support_kind_manual_help' }],
        [{ text: '💬 Support message', callback_data: 'support_kind_support' }]
    ];
}

function supportStepKind(step) {
    if (step === 'support_text_change') return 'text_change';
    if (step === 'support_manual') return 'manual_help';
    if (step === 'support_general' || step === 'support_chat') return 'support';
    return '';
}

function supportPrompt(kind) {
    const meta = NOTICE_KINDS[kind] || NOTICE_KINDS.support;
    return meta.emoji + ' <b>' + meta.label + '</b>\n<code>' + meta.code + '</code>\n\nWrite the message for this request. It is saved as a ' + meta.code + ' alert, separate from the other support types.';
}

function ticketsFromText(text) {
    const ids = [];
    const re = /(?:ticket|cartela|ካርቴላ)\s*#?\s*(\d+)/ig;
    const src = String(text || '');
    let match;
    while ((match = re.exec(src))) {
        const id = Number(match[1]);
        if (id && ids.indexOf(id) === -1) ids.push(id);
    }
    return ids;
}

function gameIdFromMethod(method) {
    const match = String(method || '').match(/(\d+)/);
    return match ? Number(match[1]) : 0;
}

function isSucceededStatus(status) {
    const key = String(status || '').toLowerCase();
    return key === 'approved' || key === 'success' || key === 'completed' || key === 'succeeded';
}

function isProcessingStatus(status) {
    const key = String(status || '').toLowerCase();
    return key === 'pending' || key === 'processing';
}

function winningTicketsFor(game, phone) {
    if (!game) return [];
    const want = String(phone || '');
    const phones = []
        .concat(game.winnerPhoneList || [])
        .concat(game.winnerPhone ? [game.winnerPhone] : [])
        .map((item) => String(item));
    if (phones.indexOf(want) === -1) return [];
    const player = (game.playersData || []).find((item) => String(item && item.phone) === want);
    const held = ((player && player.ticketsData) || []).map((ticket) => Number(ticket && ticket.id)).filter(Boolean);
    const listed = [];
    String(game.ticketId || '').split(/[^0-9]+/).forEach((part) => {
        const id = Number(part);
        if (id && listed.indexOf(id) === -1) listed.push(id);
    });
    const matched = listed.filter((id) => held.indexOf(id) !== -1);
    if (matched.length) return matched;
    if (listed.length === 1) return listed;
    return held;
}

function uniqueNumbers(list) {
    const out = [];
    (list || []).forEach((value) => {
        const id = Number(value);
        if (id && out.indexOf(id) === -1) out.push(id);
    });
    return out;
}

function shapeWinTopUps(users, transactions, games) {
    const byPhone = {};
    (users || []).forEach((user) => {
        if (!user || !user.phone) return;
        byPhone[String(user.phone)] = {
            phone: String(user.phone),
            name: user.name || user.phone,
            succeeded: false,
            processing: false,
            amount: 0,
            tickets: [],
            latest: 0
        };
    });
    const gameById = {};
    (games || []).forEach((game) => {
        if (game && game.gameId != null) gameById[Number(game.gameId)] = game;
    });

    (transactions || []).forEach((tx) => {
        if (!tx || String(tx.type || '').toLowerCase() !== 'win') return;
        const row = byPhone[String(tx.phone)];
        if (!row) return;
        const when = tx.date ? new Date(tx.date).getTime() : 0;
        if (when > row.latest) row.latest = when;
        if (isProcessingStatus(tx.status)) {
            row.processing = true;
            return;
        }
        if (!isSucceededStatus(tx.status)) return;
        row.succeeded = true;
        row.amount = Number((row.amount + (Number(tx.amount) || 0)).toFixed(2));
        const fromText = ticketsFromText([tx.smsText, tx.description, tx.method].join(' '));
        const fromGame = fromText.length ? [] : winningTicketsFor(gameById[gameIdFromMethod(tx.method)], tx.phone);
        row.tickets = uniqueNumbers(row.tickets.concat(fromText, fromGame));
    });

    return Object.keys(byPhone).map((phone) => byPhone[phone]).filter((row) => row.succeeded || row.processing).map((row) => {
        const succeeded = row.succeeded;
        return {
            phone: row.phone,
            name: row.name,
            state: succeeded ? 'succeeded' : 'processing',
            processing: row.processing && !succeeded ? true : !!row.processing && succeeded,
            message: row.processing ? PROCESSING_MESSAGE : '',
            tickets: succeeded ? row.tickets : [],
            amount: succeeded ? row.amount : 0,
            latest: row.latest
        };
    }).sort((a, b) => {
        if (a.state !== b.state) return a.state === 'succeeded' ? -1 : 1;
        return b.latest - a.latest;
    }).map((row) => {
        const copy = Object.assign({}, row);
        delete copy.latest;
        if (copy.state === 'processing') copy.processing = true;
        return copy;
    });
}

function copyFor(lang) {
    if (lang === 'en') {
        return {
            dash: 'Promoter Dashboard',
            brought: 'Invited',
            active: 'Deposited',
            bal: 'Unpaid balance',
            earned: 'Commission earned',
            perc: 'Your rate',
            link: 'Your promoter link',
            copy: 'Copy link',
            copied: 'Link copied',
            withdraw: 'Withdraw commission',
            withdrawHint: 'Paid to the account you enter. Minimum 500 ETB.',
            amount: 'Amount (min 500 ETB)',
            account: 'Bank account or phone',
            send: 'Withdraw',
            wait: 'Please wait...',
            fill: 'Fill in the amount and the account.',
            err: 'Connection error',
            history: 'Withdrawal history',
            date: 'Date',
            amt: 'Amount',
            status: 'Status',
            emptyHist: 'No withdrawals yet',
            tabHome: 'Overview',
            tabWin: 'Win Top Up',
            tabMail: 'Messages',
            help: 'Support',
            helpTitle: 'Ask for a change or for help',
            helpText: 'Change the text',
            helpManual: 'Manual assistance',
            helpHint: 'Tell us what to change, or describe the help you need.',
            helpPh: 'Write your message',
            helpSend: 'Send request',
            winHint: 'Completed winners are listed with their cartela numbers. A reward that is still open says it is being processed.',
            winEmpty: 'No completed win top ups yet',
            mailHint: 'Only messages sent by this system are shown. Each alert has its own type.',
            mailEmpty: 'No system messages yet',
            cartela: 'Cartela'
        };
    }
    return {
        dash: 'የአስተዋዋቂ ዳሽቦርድ',
        brought: 'ያመጡት',
        active: 'ገቢ ያደረጉ',
        bal: 'ያልተከፈለ ሂሳብ',
        earned: 'የተሰበሰበ ኮሚሽን',
        perc: 'የኮሚሽን መጠን',
        link: 'የኮሚሽን ማግኛ ሊንክ',
        copy: 'ሊንኩን ኮፒ አድርግ',
        copied: 'ሊንኩ ተቀድቷል',
        withdraw: 'ኮሚሽን ወጪ',
        withdrawHint: 'ወደ የሚያስገቡት አካውንት ይላካል። ቢያንስ 500 ብር።',
        amount: 'የብር መጠን (ቢያንስ 500)',
        account: 'የባንክ አካውንት ወይም ስልክ',
        send: 'ወጪ አድርግ',
        wait: 'እባክዎ ይጠብቁ...',
        fill: 'መጠኑን እና አካውንቱን ይሙሉ።',
        err: 'ግንኙነት ተቋርጧል',
        history: 'የወጪ ታሪክ',
        date: 'ቀን',
        amt: 'መጠን',
        status: 'ሁኔታ',
        emptyHist: 'ታሪክ የለም',
        tabHome: 'አጠቃላይ',
        tabWin: 'Win Top Up',
        tabMail: 'መልዕክቶች',
        help: 'ድጋፍ',
        helpTitle: 'ጽሑፍ ይቀይሩ ወይም እርዳታ ይጠይቁ',
        helpText: 'ጽሑፉን ቀይር',
        helpManual: 'በእጅ እርዳታ',
        helpHint: 'የሚቀየረውን ጽሑፍ ወይም የሚፈልጉትን እርዳታ ይጻፉ።',
        helpPh: 'መልዕክትዎን ይጻፉ',
        helpSend: 'ጥያቄ ላክ',
        winHint: 'ያለቁ አሸናፊዎች ከካርቴላ ቁጥራቸው ጋር ይታያሉ። ገና ያላለቀ ሽልማት እየተሰራ ነው ይላል።',
        winEmpty: 'የተጠናቀቀ የድል ሽልማት የለም',
        mailHint: 'በዚህ ሲስተም የተላኩ መልዕክቶች ብቻ ይታያሉ። እያንዳንዱ ማሳወቂያ የራሱ አይነት አለው።',
        mailEmpty: 'የሲስተም መልዕክት የለም',
        cartela: 'ካርቴላ'
    };
}

function renderPromoterDashboard(view) {
    const lang = view && view.lang === 'en' ? 'en' : 'am';
    const t = copyFor(lang);
    const phone = escapeHtml(view.phone || '');
    const pass = escapeHtml(view.pass || '');
    const link = escapeHtml(view.link || '');
    const history = Array.isArray(view.history) ? view.history : [];
    const name = escapeHtml(view.name || '');
    const initial = escapeHtml((String(view.name || 'A').trim().charAt(0) || 'A').toUpperCase());
    const rows = history.map((tx) => {
        const status = escapeHtml(tx.status || '');
        const key = String(tx.status || '');
        const tone = key === 'Approved' ? 'ok' : (key === 'Pending' ? 'wait' : 'bad');
        return '<div class="hist-row"><div><b>' + escapeHtml(tx.amount) + ' ETB</b><div class="k">' + escapeHtml(tx.date || '') + '</div></div><span class="pill ' + tone + '">' + status + '</span></div>';
    }).join('');
    const historyHtml = rows || '<p class="empty">' + escapeHtml(t.emptyHist) + '</p>';

    return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<title>${escapeHtml(t.dash)}</title>
<style>
  :root { --bg-dark:#07261c; --panel:#0e3a2c; --faded-green:#d4bc78; --border-color:#7a6844; --text-gray:#d4cba8; --white:#f7f1df; --gold:#e0c98a; }
  * { box-sizing: border-box; }
  body { margin:0; color:var(--white); font-family:'Segoe UI', Roboto, sans-serif; background-color:var(--bg-dark); background-image:linear-gradient(118deg, rgba(198,168,90,0.09) 1px, transparent 1px), linear-gradient(62deg, rgba(198,168,90,0.06) 1px, transparent 1px); background-size:78px 78px, 110px 110px; }
  .wrap { max-width:560px; margin:0 auto; padding:12px 12px 36px; }
  .identity { display:flex; justify-content:space-between; align-items:center; gap:10px; background:linear-gradient(135deg, rgba(18,64,48,.96), rgba(8,36,28,.98)); border:1px solid #c6a85a; border-radius:18px; padding:12px; box-shadow:inset 0 0 0 1px rgba(212,188,120,.12); }
  .who { display:flex; align-items:center; gap:10px; min-width:0; }
  .mark { width:52px; height:52px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-weight:900; color:#1a1408; background:linear-gradient(160deg,#f6e7c1,#c6a15a 55%,#8d6b32); flex:0 0 52px; }
  .kicker { font-size:11px; letter-spacing:.6px; text-transform:uppercase; color:#e6c878; font-weight:800; }
  .name { font-size:18px; font-weight:900; color:#fff; }
  .phone { font-size:12px; color:var(--text-gray); }
  .help-btn { border:1px solid #c45656; background:#3a1616; color:#fecaca; border-radius:999px; padding:8px 12px; font-weight:800; cursor:pointer; white-space:nowrap; }
  .balance-banner { margin-top:10px; background:#d4bc78; color:#1a1408; border-radius:16px; padding:14px 14px 10px; }
  .balance-banner .k { color:#3a2a12; }
  .big { font-size:30px; font-weight:900; line-height:1.1; }
  .earned { margin-top:8px; display:flex; justify-content:space-between; border-top:1px solid rgba(26,20,8,.2); padding-top:8px; font-size:13px; font-weight:800; }
  .metric-rail { margin-top:10px; display:flex; background:rgba(10,48,36,.92); border:1px solid #c6a85a; border-radius:14px; overflow:hidden; }
  .metric-rail div { flex:1; padding:10px 8px; text-align:center; }
  .metric-rail div + div { border-left:1px solid rgba(198,168,90,.45); }
  .metric-rail span { display:block; color:var(--text-gray); font-size:11px; font-weight:700; }
  .metric-rail b { display:block; margin-top:3px; font-size:18px; }
  .share-row { margin-top:10px; display:flex; justify-content:space-between; align-items:center; gap:8px; background:rgba(10,48,36,.92); border:1px solid #c6a85a; border-radius:14px; padding:10px 12px; }
  .link-text { color:#f6e7c1; font-size:12px; word-break:break-all; cursor:pointer; }
  .copy-btn { background:#d4bc78; color:#1a1408; border:none; border-radius:8px; padding:8px 12px; font-weight:800; cursor:pointer; white-space:nowrap; }
  .tabs { display:flex; gap:16px; margin:14px 2px 8px; border-bottom:1px solid rgba(198,168,90,.35); }
  .tab { background:none; border:none; border-bottom:3px solid transparent; color:var(--text-gray); padding:8px 0; font-weight:800; cursor:pointer; }
  .tab.on { color:#f6e7c1; border-bottom-color:#d4bc78; }
  .panel { display:none; }
  .panel.on { display:block; }
  .block { margin-top:10px; }
  .block h2 { margin:0 0 8px; color:#e6c878; font-size:14px; }
  .k, .hint, .empty { color:var(--text-gray); font-size:12px; }
  .hist-row, .person, .note { display:flex; justify-content:space-between; align-items:center; gap:8px; background:rgba(10,48,36,.92); border:1px solid #c6a85a; border-radius:12px; padding:10px 12px; margin-bottom:8px; }
  .person, .note { display:block; }
  .person.processing { border-style:dashed; }
  input, textarea { width:100%; border:1px solid #7a6844; background:rgba(0,0,0,.35); color:#fff; border-radius:12px; padding:12px; margin-bottom:8px; font-size:16px; }
  .go { width:100%; border:1px solid #f6e7c1; border-radius:14px; padding:13px; font-weight:900; background:linear-gradient(180deg,#f0d48a,#b8923e); color:#1a1408; cursor:pointer; }
  .pill { border-radius:999px; padding:2px 8px; font-size:11px; font-weight:800; }
  .pill.ok { background:#14543c; color:#bbf7d0; }
  .pill.wait { background:#3f3208; color:#fde68a; }
  .pill.bad { background:#4a1d1d; color:#fecaca; }
  .badge { display:inline-block; border-radius:999px; padding:2px 8px; font-size:11px; font-weight:900; margin-bottom:4px; }
  .kind-commission { background:#14543c; color:#bbf7d0; }
  .kind-deposit_pending { background:#3f3208; color:#fde68a; }
  .kind-deposit_approved { background:#166534; color:#dcfce7; }
  .kind-win_topup { background:#3f2e12; color:#f6e7c1; }
  .kind-withdrawal { background:#4a1d1d; color:#fecaca; }
  .kind-text_change { background:#1e3a5f; color:#bfdbfe; }
  .kind-manual_help { background:#4a1d40; color:#fbcfe8; }
  .kind-support { background:#4a3412; color:#fcd34d; }
  .mask { display:none; position:fixed; inset:0; background:rgba(0,0,0,.72); align-items:flex-end; justify-content:center; }
  .mask.show { display:flex; }
  .sheet { width:min(520px,100%); background:#0e3a2c; border:1px solid #c6a85a; border-radius:18px 18px 0 0; padding:16px; }
  .choices { display:flex; gap:8px; margin-bottom:8px; }
  .choices button { flex:1; border-radius:10px; border:1px solid #7a6844; background:#07261c; color:#f7f1df; padding:10px; font-weight:800; cursor:pointer; }
  .choices button.on { background:#d4bc78; color:#1a1408; }
</style>
</head>
<body>
<div class="wrap">
  <header class="identity">
    <div class="who">
      <div class="mark">${initial}</div>
      <div>
        <div class="kicker">አንበሳው ቢንጎ · ${escapeHtml(t.dash)}</div>
        <div class="name">${name || escapeHtml(t.dash)}</div>
        <div class="phone">${phone}</div>
      </div>
    </div>
    <button class="help-btn" id="promoter-help-btn" type="button">🔴 ${escapeHtml(t.help)}</button>
  </header>
  <section class="balance-banner">
    <div class="k">${escapeHtml(t.bal)}</div>
    <div class="big" id="unpaidBal">${escapeHtml(view.unpaid)}</div>
    <div class="earned"><span>${escapeHtml(t.earned)}</span><b>${escapeHtml(view.earned)}</b></div>
  </section>
  <section class="metric-rail">
    <div><span>${escapeHtml(t.brought)}</span><b>${Number(view.invited) || 0}</b></div>
    <div><span>${escapeHtml(t.active)}</span><b>${Number(view.active) || 0}</b></div>
    <div><span>${escapeHtml(t.perc)}</span><b>${escapeHtml(view.percent)}%</b></div>
  </section>
  <section class="share-row">
    <div style="min-width:0;">
      <div class="k">${escapeHtml(t.link)}</div>
      <div class="link-text" id="promo-link" data-link="${link}">${link}</div>
    </div>
    <button class="copy-btn" id="copy-link" type="button">${escapeHtml(t.copy)}</button>
  </section>
  <div class="tabs">
    <button class="tab on" type="button" data-tab="overview">${escapeHtml(t.tabHome)}</button>
    <button class="tab" type="button" data-tab="wins">${escapeHtml(t.tabWin)}</button>
    <button class="tab" type="button" data-tab="mail">${escapeHtml(t.tabMail)}</button>
  </div>
  <section class="panel on" id="panel-overview">
    <div class="block">
      <h2>${escapeHtml(t.history)}</h2>
      ${historyHtml}
    </div>
    <div class="block">
      <h2>${escapeHtml(t.withdraw)}</h2>
      <p class="hint">${escapeHtml(t.withdrawHint)}</p>
      <input id="wAmt" type="number" placeholder="${escapeHtml(t.amount)}">
      <input id="wAcc" type="text" placeholder="${escapeHtml(t.account)}">
      <button class="go" id="wBtn" type="button">${escapeHtml(t.send)}</button>
      <div class="hint" id="loader" style="display:none;">${escapeHtml(t.wait)}</div>
    </div>
  </section>
  <section class="panel" id="panel-wins">
    <p class="hint">${escapeHtml(t.winHint)}</p>
    <div id="win-topup-list"><p class="empty">${escapeHtml(t.winEmpty)}</p></div>
  </section>
  <section class="panel" id="panel-mail">
    <p class="hint">${escapeHtml(t.mailHint)}</p>
    <div id="notice-list"><p class="empty">${escapeHtml(t.mailEmpty)}</p></div>
  </section>
</div>
<div class="mask" id="help-mask">
  <div class="sheet">
    <h2 style="margin:0 0 6px; color:var(--gold); font-size:16px;">${escapeHtml(t.helpTitle)}</h2>
    <p class="hint">${escapeHtml(t.helpHint)}</p>
    <div class="choices">
      <button type="button" class="on" id="kind-text" data-kind="text_change">${escapeHtml(t.helpText)}</button>
      <button type="button" id="kind-manual" data-kind="manual_help">${escapeHtml(t.helpManual)}</button>
    </div>
    <textarea id="help-text" rows="4" placeholder="${escapeHtml(t.helpPh)}"></textarea>
    <button class="go" id="help-send" type="button">${escapeHtml(t.helpSend)}</button>
  </div>
</div>
<script>
  const auth = { phone: ${jsLiteral(view.phone || '')}, pass: ${jsLiteral(view.pass || '')} };
  const copy = ${jsLiteral({ copied: t.copied, fill: t.fill, err: t.err, winEmpty: t.winEmpty, mailEmpty: t.mailEmpty, cartela: t.cartela, processing: PROCESSING_MESSAGE })};
  let helpKind = 'text_change';
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  }
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((item) => item.classList.toggle('on', item === btn));
      document.querySelectorAll('.panel').forEach((panel) => panel.classList.toggle('on', panel.id === 'panel-' + btn.getAttribute('data-tab')));
      if (btn.getAttribute('data-tab') === 'wins') loadWins();
      if (btn.getAttribute('data-tab') === 'mail') loadNotices();
    });
  });
  function copyPromoLink() {
    const link = document.getElementById('promo-link').getAttribute('data-link') || '';
    if (navigator.clipboard) navigator.clipboard.writeText(link);
    alert(copy.copied);
  }
  document.getElementById('promo-link').addEventListener('click', copyPromoLink);
  document.getElementById('copy-link').addEventListener('click', copyPromoLink);
  document.getElementById('wBtn').addEventListener('click', async () => {
    const amt = document.getElementById('wAmt').value;
    const acc = document.getElementById('wAcc').value;
    if (!amt || !acc) return alert(copy.fill);
    document.getElementById('wBtn').style.display = 'none';
    document.getElementById('loader').style.display = 'block';
    try {
      const res = await fetch('/api/promoter/withdraw', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ phone: auth.phone, pass: auth.pass, amount: amt, account: acc }) });
      const data = await res.json();
      alert(data.message || '');
      if (data.success) window.location.reload();
    } catch (e) { alert(copy.err); }
    document.getElementById('wBtn').style.display = 'block';
    document.getElementById('loader').style.display = 'none';
  });
  function paintWins(rows) {
    const root = document.getElementById('win-topup-list');
    if (!rows.length) { root.innerHTML = '<p class="empty">' + esc(copy.winEmpty) + '</p>'; return; }
    root.innerHTML = rows.map((row) => {
      if (row.state !== 'succeeded') {
        return '<div class="person processing"><b>' + esc(row.name) + '</b><div>' + esc(row.message || copy.processing) + '</div></div>';
      }
      const tickets = (row.tickets || []).map((id) => '#' + id).join(', ') || '—';
      const pending = row.message ? '<div>' + esc(row.message) + '</div>' : '';
      return '<div class="person succeeded"><b>' + esc(row.name) + '</b><div>' + esc(copy.cartela) + ' ' + esc(tickets) + '</div><div>' + esc(row.amount) + ' ETB</div>' + pending + '</div>';
    }).join('');
  }
  async function loadWins() {
    const root = document.getElementById('win-topup-list');
    root.innerHTML = '<p class="empty">...</p>';
    try {
      const res = await fetch('/api/promoter/win-topups?phone=' + encodeURIComponent(auth.phone) + '&pass=' + encodeURIComponent(auth.pass));
      const data = await res.json();
      paintWins((data && data.rows) || []);
    } catch (e) { root.innerHTML = '<p class="empty">' + esc(copy.err) + '</p>'; }
  }
  function paintNotices(rows) {
    const root = document.getElementById('notice-list');
    if (!rows.length) { root.innerHTML = '<p class="empty">' + esc(copy.mailEmpty) + '</p>'; return; }
    root.innerHTML = rows.map((row) => {
      return '<article class="note"><div class="badge kind-' + esc(row.kind) + '">' + esc(row.code || row.kind) + '</div><div><b>' + esc(row.label || row.title) + '</b></div><div class="hint">' + esc(row.body || '') + '</div></article>';
    }).join('');
  }
  async function loadNotices() {
    const root = document.getElementById('notice-list');
    root.innerHTML = '<p class="empty">...</p>';
    try {
      const res = await fetch('/api/promoter/notices?phone=' + encodeURIComponent(auth.phone) + '&pass=' + encodeURIComponent(auth.pass));
      const data = await res.json();
      paintNotices((data && data.notices) || []);
    } catch (e) { root.innerHTML = '<p class="empty">' + esc(copy.err) + '</p>'; }
  }
  document.getElementById('promoter-help-btn').addEventListener('click', () => document.getElementById('help-mask').classList.add('show'));
  document.getElementById('help-mask').addEventListener('click', (event) => { if (event.target.id === 'help-mask') event.currentTarget.classList.remove('show'); });
  document.querySelectorAll('.choices button').forEach((btn) => {
    btn.addEventListener('click', () => {
      helpKind = btn.getAttribute('data-kind');
      document.querySelectorAll('.choices button').forEach((item) => item.classList.toggle('on', item === btn));
    });
  });
  document.getElementById('help-send').addEventListener('click', async () => {
    const text = document.getElementById('help-text').value.trim();
    if (!text) return alert(copy.fill);
    try {
      const res = await fetch('/api/promoter/support', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ phone: auth.phone, pass: auth.pass, kind: helpKind, text: text }) });
      const data = await res.json();
      alert(data.message || '');
      if (data.success) { document.getElementById('help-text').value = ''; document.getElementById('help-mask').classList.remove('show'); }
    } catch (e) { alert(copy.err); }
  });
</script>
</body>
</html>`;
}

module.exports = {
    NOTICE_KINDS,
    PROCESSING_MESSAGE,
    escapeHtml,
    supportKind,
    formatNotice,
    systemNoticesOnly,
    supportChooserText,
    supportChooserKeyboard,
    supportStepKind,
    supportPrompt,
    ticketsFromText,
    shapeWinTopUps,
    renderPromoterDashboard
};
