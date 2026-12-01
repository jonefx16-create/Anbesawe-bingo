'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const desk = require('./promoterDesk');

const won = { phone: '0911000001', name: 'Abel', type: 'win', status: 'Approved', amount: 80, smsText: 'Bingo Win - Ticket #18', method: 'Game #4', date: '2026-05-01T00:00:00.000Z' };
const pending = { phone: '0911000002', name: 'Bereket', type: 'win', status: 'Pending', amount: 40, smsText: 'Bingo Win - Ticket #99', method: 'Game #5', date: '2026-05-02T00:00:00.000Z' };
const rejected = { phone: '0911000003', name: 'Chala', type: 'win', status: 'Rejected', amount: 10, smsText: 'Bingo Win - Ticket #7', date: '2026-05-03T00:00:00.000Z' };
const deposit = { phone: '0911000001', name: 'Abel', type: 'deposit', status: 'Approved', amount: 100, smsText: 'bank mail', date: '2026-05-04T00:00:00.000Z' };
const fromHistory = { phone: '0911000004', name: 'Desta', type: 'win', status: 'Completed', amount: 25, smsText: '', method: 'Game #9', date: '2026-05-05T00:00:00.000Z' };

const users = [
    { phone: '0911000001', name: 'Abel' },
    { phone: '0911000002', name: 'Bereket' },
    { phone: '0911000003', name: 'Chala' },
    { phone: '0911000004', name: 'Desta' },
    { phone: '0911000005', name: 'No Win' }
];
const games = [{
    gameId: 9,
    ticketId: '33',
    winnerPhone: '0911000004',
    winnerPhoneList: ['0911000004'],
    playersData: [{ phone: '0911000004', ticketsData: [{ id: 33 }, { id: 34 }] }]
}];

const rows = desk.shapeWinTopUps(users, [won, pending, rejected, deposit, fromHistory], games);
const abel = rows.find((row) => row.phone === '0911000001');
const bereket = rows.find((row) => row.phone === '0911000002');
const desta = rows.find((row) => row.phone === '0911000004');
assert.ok(abel && abel.state === 'succeeded', 'a completed win is listed');
assert.deepStrictEqual(abel.tickets, [18]);
assert.strictEqual(abel.amount, 80);
assert.ok(!rows.some((row) => row.phone === '0911000003'), 'a rejected win is not listed');
assert.ok(!rows.some((row) => row.phone === '0911000005'), 'a user with no win is not listed');
assert.strictEqual(bereket.state, 'processing');
assert.strictEqual(bereket.message, 'rewards are being processed');
assert.deepStrictEqual(bereket.tickets, [], 'a processing reward does not show cartela numbers');
assert.ok(desta && desta.state === 'succeeded');
assert.deepStrictEqual(desta.tickets, [33], 'a succeeded win shows the winning cartela');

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
    link: 'https://t.me/anbesaw_bingo_bot?start=promo_ABC',
    history: [{ date: '5/1/2026', amount: 500, status: 'Pending' }]
});
assert.ok(html.includes('#07261c'), 'the dashboard uses the game page background');
assert.ok(html.includes('#d4bc78') && html.includes('class="balance-banner"'), 'the balance uses the game gold');
assert.ok(html.includes('class="identity"') && html.includes('Abel') && html.includes('class="metric-rail"'), 'the dashboard shows identity and a metric rail');
assert.ok(!html.includes('grid-template-columns: 1fr 1fr'), 'the old two-column stat grid is gone');
assert.ok(!html.includes('#0f172a'), 'the old slate background is gone');
assert.ok(html.includes('Win Top Up') && html.includes('id="win-topup-list"'));
assert.ok(html.includes('id="promoter-help-btn"') && html.includes('data-kind="text_change"') && html.includes('data-kind="manual_help"'));
assert.ok(html.includes('id="notice-list"') && html.includes('/api/promoter/notices'));
assert.ok(html.includes('/api/promoter/win-topups') && html.includes('/api/promoter/withdraw'));
assert.ok(html.includes('rewards are being processed'));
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
assert.ok(server.includes("pushSystemNotice(user, 'win_topup'"), 'a win alert is labeled as a win top up');
assert.ok(server.includes("pushSystemNotice(user, 'deposit_approved'"), 'a deposit approval is its own alert');
assert.ok(server.includes("pushSystemNotice(user, 'deposit_pending'"), 'a pending deposit is its own alert');
assert.ok(server.includes('ln.support_msg'), 'the support button sends the short support note');
assert.ok(!server.includes('መልሱ በዚሁ ቦት') && !server.includes('The reply comes back in this bot'), 'the bot-reply line is gone');
assert.ok(server.includes('🔴 ድጋፍ') && server.includes('🔴 Support'), 'support has a red mark');
assert.ok(server.includes('📣 ልዩ አስተዋዋቂ') && server.includes('📣 Special Announcements'), 'announcements is renamed');
assert.ok(server.includes('btn_promocode'), 'the telegram promo code button stays');
assert.ok(server.includes("source: 'system'"), 'stored alerts are marked as sent by this system');

console.log('promoter dashboard checks passed');
