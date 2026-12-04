'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const desk = require('./promoterDesk');

const notices = desk.systemNoticesOnly([
    { source: 'system', kind: 'text_change', body: 'change the jackpot label', date: 1 },
    { source: 'system', kind: 'manual_help', body: 'please call me', date: 2 },
    { source: 'system', kind: 'support', body: 'where is my deposit', date: 3 },
    { source: 'email', kind: 'support', body: 'outside inbox' },
    { source: 'system', kind: 'newsletter', body: 'not from this system' },
    { source: 'bank', kind: 'deposit_approved', body: 'raw bank sms' }
]);
assert.deepStrictEqual(notices.map((row) => row.kind), ['text_change', 'manual_help', 'support']);
assert.ok(!notices.some((row) => /outside inbox|newsletter|raw bank sms/.test(row.body)));

const textChange = desk.formatNotice('text_change', 'Rename the banner');
const manual = desk.formatNotice('manual_help', 'A person should check this account');
const support = desk.formatNotice('support', 'I cannot withdraw');
assert.notStrictEqual(textChange.code, manual.code);
assert.notStrictEqual(manual.code, support.code);
assert.notStrictEqual(textChange.html, manual.html);
assert.ok(textChange.html.includes('TEXT CHANGE') && manual.html.includes('MANUAL HELP') && support.html.includes('SUPPORT'));
assert.strictEqual(desk.supportStepKind('support_text_change'), 'text_change');
assert.strictEqual(desk.supportStepKind('support_manual'), 'manual_help');
assert.strictEqual(desk.supportStepKind('support_general'), 'support');
assert.deepStrictEqual(desk.supportChooserKeyboard().map((row) => row[0].callback_data), [
    'support_kind_text_change',
    'support_kind_manual_help',
    'support_kind_support'
]);

const html = desk.renderPromoterDashboard({
    lang: 'en',
    phone: '0911',
    pass: 'secret',
    name: 'Abel',
    invited: 3,
    active: 1,
    unpaid: '500 ETB',
    earned: '900 ETB',
    percent: 10,
    link: 'https://t.me/anbasawbingo_bot?start=promo_ABC',
    history: [{ date: '5/1/2026', amount: 500, status: 'Pending' }]
});
assert.ok(html.includes('#07261c'), 'the dashboard uses the game page background');
assert.ok(html.includes('#d4bc78') && html.includes('class="balance-banner"'), 'the balance uses the game gold');
assert.ok(html.includes('class="identity"') && html.includes('Abel') && html.includes('class="metric-rail"'), 'the dashboard shows identity and a metric rail');
assert.ok(!html.includes('grid-template-columns: 1fr 1fr'), 'the old two-column stat grid is gone');
assert.ok(!html.includes('#0f172a'), 'the old slate background is gone');
assert.ok(!html.includes('Win Top Up') && !html.includes('win-topup'), 'the added win top up tab is gone');
assert.ok(!html.includes('id="promoter-help-btn"') && !html.includes('እርዳታ') && !html.includes('data-kind="manual_help"'), 'the promoter help note is gone');
assert.ok(!html.includes('id="notice-list"') && !html.includes('መልዕክቶች') && !html.includes('>Messages<') && !html.includes('data-tab="mail"'), 'the messages section is gone');
assert.ok(html.includes('/api/promoter/withdraw'));
assert.ok(!html.includes('Promo Code') && !html.includes('/promo_app'));

const script = (html.match(/<script>([\s\S]*?)<\/script>/) || [])[1];
const scriptPath = path.join(__dirname, '.promoter-dashboard-syntax.js');
fs.writeFileSync(scriptPath, script);
try {
    execFileSync(process.execPath, ['--check', scriptPath], { stdio: 'pipe' });
} finally {
    fs.unlinkSync(scriptPath);
}

const server = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8');
assert.ok(server.includes('promoterDesk.renderPromoterDashboard'), 'the promoter page uses the new layout');
assert.ok(server.includes("kind: 'commission'") || server.includes("notifyCommission"), 'commission alerts keep their own type');
assert.ok(server.includes('እንኳን ደስ አሎት!</b> (Round #${gameId})'), 'a win still sends the original congratulations message');
assert.ok(!server.includes("pushSystemNotice(user, 'win_topup'") && !server.includes('/api/promoter/win-topups'), 'the win payout is not wrapped in a new top-up alert');
assert.ok(server.includes("pushSystemNotice(user, 'deposit_approved'"), 'a deposit approval is its own alert');
assert.ok(server.includes("pushSystemNotice(user, 'deposit_pending'"), 'a pending deposit is its own alert');
assert.ok(server.includes('ln.support_msg'), 'the support button sends the short support note');
assert.ok(server.includes('const SUPPORT_URL = "https://t.me/anbesawebingosupport"'), 'support opens @anbesawebingosupport');
assert.ok(server.includes('text: "Support"'), 'support shows a Support button');
assert.ok(server.includes('url: SUPPORT_URL'), 'the Support button opens Telegram directly');
assert.ok(!server.includes('https://t.me/anbesawbingo"') && !server.includes('@anbesawbingo') && !server.includes('Demo Support'), 'support does not open the old account');
assert.ok(server.includes('const BOT_USERNAME = "anbasawbingo_bot"'), 'invite links use @anbasawbingo_bot');
assert.ok(server.includes('referredBy: user.phone, referredViaPromo: true'), 'the promoter dashboard counts only special-link signups');
assert.ok(server.includes('const countInvite = !promo'), 'a special-link signup is not added to the regular referral count');
assert.ok(server.includes('telegramStartLink(user.refCode)') && server.includes('telegramStartLink(`promo_${user.refCode}`)') && server.includes('telegramStartLink(`promo_${myCode}`)'), 'bot invite and promoter links use the real bot');
assert.ok(server.includes('telegramLinkHtml(normalLink)') && server.includes('telegramLinkHtml(promoLink)'), 'normal and promoter invite urls are tappable links');
assert.ok(server.includes('>@${BOT_USERNAME}</a>'), 'invite links show @anbasawbingo_bot');
assert.ok(server.includes('text: "🔗 @anbasawbingo_bot", url: normalLink') && server.includes('text: "📣 @anbasawbingo_bot", url: promoLink'), 'both invite buttons show @anbasawbingo_bot');
assert.ok(html.includes('href="https://t.me/anbasawbingo_bot?start=promo_ABC"') && html.includes('>@anbasawbingo_bot</a>'), 'the promoter dashboard invite shows @anbasawbingo_bot');
assert.ok(!server.includes('anbesaw_bingo_bot'), 'the old bot username is gone');
assert.ok(server.includes('ልዩ አስተዋዋቂ ለመሆን አድሚን ያናግሩ፦ <a href="${SUPPORT_URL}">@anbesawebingosupport</a>'), 'special promoter links to @anbesawebingosupport');
assert.ok(server.includes('text: "@anbesawebingosupport", url: SUPPORT_URL'), 'special promoter has a Telegram button');
assert.ok(!server.includes('መልሱ በዚሁ ቦት') && !server.includes('The reply comes back in this bot'), 'the bot-reply line is gone');
assert.ok(server.includes('🔴 ድጋፍ') && server.includes('🔴 Support'), 'support has a red mark');
assert.ok(server.includes('📣 ልዩ አስተዋዋቂ') && server.includes('📣 Special Announcements'), 'announcements is renamed');
assert.ok(server.includes('btn_promocode'), 'the telegram promo code button stays');
assert.ok(server.includes("source: 'system'"), 'stored alerts are marked as sent by this system');

console.log('promoter dashboard checks passed');
