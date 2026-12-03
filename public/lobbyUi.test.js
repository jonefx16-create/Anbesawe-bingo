const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');

function between(source, start, end) {
    const from = source.indexOf(start);
    assert.notStrictEqual(from, -1, 'missing ' + start);
    const to = source.indexOf(end, from + start.length);
    assert.notStrictEqual(to, -1, 'missing end after ' + start);
    return source.slice(from, to);
}

const lobby = between(html, 'class="lobby-trio"', 'grid-subtitle-row');
assert.ok(!lobby.includes('id="boost-box-wrapper"'), 'dershe bonus card is removed');
assert.ok(!lobby.includes('የደራሽ ቦነስ'), 'dershe bonus label is gone');
assert.ok(lobby.includes('class="lobby-spacer"'), 'the middle of the lobby row stays open');
assert.ok(lobby.includes('dershe-box'), 'the prize box sits in the corner');
assert.ok(html.includes('.dershe-box { background: #d4bc78'), 'the prize box uses the AM gold');
assert.ok(!html.includes('ከ 100 ብር ጀምሮ'), 'the 100 birr deposit notice is gone');
assert.ok(!html.includes('id="dynamic-dep-banner"'), 'the deposit announcement is removed');
assert.ok(lobby.includes('id="h-lbl-derash"'), 'the prize label remains');
assert.strictEqual((lobby.match(/class="new-timer-box lobby-card/g) || []).length, 2, 'timer and prize are the only lobby cards');
assert.ok(html.includes('const TOTAL_CARDS = 550'), 'the lobby offers 550 kartelas');
assert.ok(html.includes('for (let i = 1; i <= TOTAL_CARDS; i++)'), 'the card grid uses the 550 count');
assert.ok(html.includes('minimum-scale=1') && html.includes('user-scalable=no'), 'viewport zoom is locked');
assert.ok(html.includes('id="sound-toggle" class="live-sound"'), 'speaker control remains');
assert.ok(!html.includes('id="prof-played"') && !html.includes('id="prof-won"'), 'profile stat boxes are removed');
assert.ok(html.includes('.mb-cell { background: #0c3326;'), 'master board cells use the theme color');

assert.ok(html.includes("const kColors = ['#8a6430', '#1c6344', '#a07d38', '#124e38', '#c6a15a']"), 'kartela palette matches the emerald and gold theme');
const tickets = between(html, 'function renderConfirmedTickets', 'function buildMasterBoard');
assert.ok(tickets.includes('kColors[i]'), 'player kartelas use the theme palette');
assert.ok(!tickets.includes('bColors[i]'), 'player kartelas no longer use the rainbow headers');
assert.ok(html.includes('.t-cell.marked { background: #d4bc78'), 'marked kartela cells are gold');

const wallet = between(html, 'id="wallet-page"', 'id="rank-page"');
assert.strictEqual((wallet.match(/class="wallet-card"/g) || []).length, 2, 'wallet splits play and main into two cards');
assert.ok(wallet.indexOf('id="wal-btn-dep"') < wallet.indexOf('id="wal-btn-wit"'), 'deposit stays with play wallet and withdraw with main wallet');
assert.ok(wallet.includes('id="play-bal"') && wallet.includes('id="main-bal"'), 'both balances remain');
assert.ok(wallet.includes('id="wallet-history-list"'), 'transaction history remains');

const profile = between(html, 'id="profile-page"', 'id="navbar"');
const actions = between(profile, 'class="prof-actions"', 'id="prof-history-panel"');
assert.ok(actions.indexOf('id="prof-history-btn"') < actions.indexOf('id="prof-help-lbl"'), 'game history leads the profile actions');
assert.ok(actions.includes('prof-history-btn wide'), 'game history starts a new tile layout');
assert.ok(!profile.includes('prof-guide-lbl') && !profile.includes('openGuideModal'), 'guide and rules is off the profile');
for (const id of ['prof-help-lbl', 'prof-pw-lbl', 'prof-out-lbl', 'prof-history-back']) {
    assert.ok(profile.includes('id="' + id + '"'), 'profile still has ' + id);
}
assert.ok(html.includes('#161226') && html.includes('#wallet-page .wallet-card'), 'profile and wallet use a separate color scheme');
assert.ok(html.includes('data-bankname="telebirr"') && html.includes('data-bankname="cbe"') && !/mpesa|m-pesa/i.test(html), 'withdraw keeps Telebirr and CBE and has no M-Pesa button');
assert.ok(html.includes('#7c3aed 0%, #db2777') && html.includes('class="claim-mark"'), 'the claim button has a new color and shape');
assert.ok(!profile.includes('prof-promo-lbl') && !profile.includes('Promo Code') && !profile.includes('/promo_app'), 'promo code box is off the profile');
const gamePage = between(html, 'id="game-page"', 'id="ticket-page"');
assert.ok(!gamePage.includes('/promo_app') && !gamePage.includes('Promo Code'), 'promo code box is off the match screen');
assert.ok(!profile.includes('id="prof-tab-history"'), 'duplicate game history tab is gone');

const nav = between(html, 'id="navbar"', '</nav>');
for (const id of ['nav-home', 'nav-ticket', 'nav-wallet', 'nav-rank', 'nav-profile']) {
    assert.ok(nav.includes('id="' + id + '"'), 'bottom nav still has ' + id);
    const item = nav.slice(nav.indexOf('id="' + id + '"'), nav.indexOf('id="' + id + '"') + 700);
    assert.ok(item.includes('<svg'), id + ' uses a theme icon');
}

const script = (html.match(/<script>([\s\S]*?)<\/script>/) || [])[1];
assert.ok(script, 'page script is present');
const scriptPath = path.join(__dirname, '.lobby-ui-syntax.js');
fs.writeFileSync(scriptPath, script);
try {
    execFileSync(process.execPath, ['--check', scriptPath], { stdio: 'pipe' });
} finally {
    fs.unlinkSync(scriptPath);
}

console.log('lobby ui checks passed');
