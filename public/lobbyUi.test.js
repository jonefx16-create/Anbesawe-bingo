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

const withdrawBanks = between(html, 'id="wit-bank-grid"', 'id="dynamic-wit-banner"');
const depositBanks = between(html, 'id="dep-bank-grid"', 'id="dep-copy-box"');
assert.ok(withdrawBanks.includes('data-bankname="telebirr"') && withdrawBanks.includes('data-bankname="cbe"') && withdrawBanks.includes('data-bankname="mpesa"'), 'withdraw offers Telebirr, CBE Birr, and M-Pesa');
assert.ok(!/mpesa|m-pesa/i.test(depositBanks), 'deposit does not offer M-Pesa');
assert.ok(html.includes('በጋራ ያሸነፉ ተጫዋቾች'), 'a shared win names the players who won together');
assert.ok(!html.includes('በጋራ አሸንፈዋል'), 'a shared win does not use the old together line');
assert.ok(html.includes('class="win-shared-count"'), 'a shared win shows the winner count beside the header');
assert.ok(html.includes('class="win-card-no">#${w.ticket}'), 'each shared winner shows a cartela chip');
assert.ok(html.includes('id="win-ticket">#${data.ticketId}'), 'a solo win prefixes the cartela with #');
assert.ok(html.includes('.prof-actions { display: flex; flex-direction: column; gap: 8px;'), 'profile actions from history through logout are separate rows');
assert.ok(html.includes('.prof-list-btn.logout { color: #f0c2c2; margin-top: 6px;'), 'logout sits apart from the profile actions');

const wallet = between(html, 'id="wallet-page"', 'id="rank-page"');
assert.strictEqual((wallet.match(/class="wallet-card"/g) || []).length, 2, 'wallet splits play and main into two cards');
assert.ok(wallet.indexOf('id="wal-btn-dep"') < wallet.indexOf('id="wal-btn-wit"'), 'deposit stays with play wallet and withdraw with main wallet');
assert.ok(wallet.includes('id="play-bal"') && wallet.includes('id="main-bal"'), 'both balances remain');
assert.ok(wallet.includes('id="wallet-history-list"'), 'transaction history remains');

const profile = between(html, 'id="profile-page"', 'id="navbar"');
const actions = between(profile, 'class="prof-actions"', 'id="prof-history-panel"');
assert.ok(actions.indexOf('id="prof-history-btn"') < actions.indexOf('id="prof-help-lbl"'), 'game history leads the profile actions');
assert.ok(html.includes('https://t.me/anbasawbingo_bot?start='), 'the profile invite link opens @anbasawbingo_bot');
assert.ok(html.includes('>@anbasawbingo_bot<') && html.includes('refText.innerText = "@anbasawbingo_bot"'), 'the profile invite shows @anbasawbingo_bot');
assert.ok(html.includes('window.location.href = myRefLink'), 'tapping the profile invite link opens it');
assert.ok(!html.includes('anbesaw_bingo_bot'), 'the profile invite link does not use the old bot name');
assert.ok(actions.includes('https://t.me/anbesawebingosupport'), 'profile Need Help opens @anbesawebingosupport');
assert.ok(!actions.includes('https://t.me/anbesawbingo'), 'profile Need Help does not open the old account');
assert.ok(!actions.includes('prof-guide-lbl') && !actions.includes('የጨዋታው መመሪያ') && !actions.includes('openGuideModal'), 'the profile guide is gone');
for (const id of ['prof-help-lbl', 'prof-pw-lbl', 'prof-out-lbl', 'prof-history-back']) {
    assert.ok(profile.includes('id="' + id + '"'), 'profile still has ' + id);
}
assert.ok(!profile.includes('prof-promo-lbl') && !profile.includes('Promo Code') && !profile.includes('/promo_app'), 'promo code box is off the profile');
const gamePage = between(html, 'id="game-page"', 'id="ticket-page"');
assert.ok(!gamePage.includes('/promo_app') && !gamePage.includes('Promo Code'), 'promo code box is off the match screen');
assert.ok(!profile.includes('id="prof-tab-history"'), 'duplicate game history tab is gone');

const nav = between(html, 'id="navbar"', '</nav>');
assert.ok(nav.indexOf('id="nav-home"') < nav.indexOf('id="nav-wallet"') && nav.indexOf('id="nav-wallet"') < nav.indexOf('id="nav-ticket"'), 'wallet sits before ticket');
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

const server = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
const botWelcome = '🦁 አንበሳው 👑 ቢንጎ\\n\\n🎉 እንኳን ወደ ANBESAW BINGO በደህና መጡ! 🎉\\n\\nበኢትዮጵያ እጅግ አስተማማኝ፣ ፈጣን እና ግልጽ የሆነው የቢንጎ መድረክ! ይጫወቱ፣ የንጉሱን ድል ያጣጥሙ፣ ያሸነፉትንም ያለምንም መዘግየት ወዲያውኑ ወደ ሂሳብዎ ያስገቡ።\\n\\n👇 ለመጀመር ከታች ካሉት አማራጮች አንዱን ይምረጡ';
assert.ok(server.includes(botWelcome), 'start sends the long Amharic welcome');
const startAt = server.indexOf("bot.onText(/\\/start");
const startBody = server.slice(startAt, startAt + 1200);
assert.ok(startBody.includes('sendPhoto(chatId, WELCOME_PHOTO_URL, { caption: ln.welcome'), 'start sends the welcome photo with that caption');
assert.ok(server.includes("path.join(__dirname, 'public', 'anbasaw-bingo-house.jpg')"), 'welcome photo is the Anbasaw Bingo logo');
assert.ok(!server.includes('i.postimg.cc/fyRC4Vsq'), 'the old Habesha welcome photo is gone');
const profileBtn = server.slice(server.indexOf("text === '/profile'"), server.indexOf("text === '/profile'") + 700);
assert.ok(profileBtn.includes('sendPhoto(chatId, WELCOME_PHOTO_URL'), 'profile sends the same logo');
const playAt = server.indexOf("text.includes('ቢንጎ ተጫወት')");
const playBody = server.slice(playAt, playAt + 400);
assert.ok(playBody.includes('ln.play_msg') && !playBody.includes('ln.welcome') && !playBody.includes('sendPhoto'), 'play bingo opens the game and does not resend the welcome');
assert.ok(server.includes('play_msg: "🦁 በአንበሳው ቢንጎ ይጫወቱ፣ የንጉሱን ድል ያጣጥሙ! ፈጣን ክፍያ እና ታማኝ ጨዋታ ከልዩ ሽልማቶች ጋር 👑🎁"'), 'play bingo shows the short Amharic line');
const profileAt = server.indexOf('የእርስዎ ፕሮፋይል');
const profileText = server.slice(profileAt, profileAt + 500);
assert.ok(profileAt !== -1 && !profileText.includes('መለያ') && !profileText.includes('refCode'), 'the profile reply omits the id label and the id');
const witKeyboard = server.slice(server.indexOf("text.includes('ወጪ')"), server.indexOf("text.includes('ወጪ')") + 900);
assert.ok(witKeyboard.includes('wit_TeleBirr') && witKeyboard.includes('wit_CBEBirr') && witKeyboard.includes('wit_MPesa'), 'bot withdraw offers Telebirr, CBE, and M-Pesa');
const depKeyboard = server.slice(server.indexOf("text.includes('ገቢ')"), server.indexOf("text.includes('ገቢ')") + 500);
assert.ok(!depKeyboard.includes('wit_MPesa') && !depKeyboard.includes('M-Pesa'), 'deposit does not offer M-Pesa');

console.log('lobby ui checks passed');
