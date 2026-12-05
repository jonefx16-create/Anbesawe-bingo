'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const engine = require('./index');

function rowGrid() {
    return [
        [1, 16, 31, 46, 61],
        [2, 17, 32, 47, 62],
        [3, 18, 'FREE', 48, 63],
        [4, 19, 34, 49, 64],
        [5, 20, 35, 50, 65]
    ];
}

assert.strictEqual(engine.PLAYABLE_CARDS, 550);
assert.strictEqual(engine.isPlayableCartela(1), true);
assert.strictEqual(engine.isPlayableCartela(550), true);
assert.strictEqual(engine.isPlayableCartela(551), false);
assert.strictEqual(engine.isPlayableCartela(600), false);
assert.strictEqual(engine.isPlayableCartela(700), false);

const board = engine.createCardBoard(engine.TOTAL_CARDS);
const drawn = [];
for (let i = 0; i < 600; i++) {
    const id = board.takeRandomFree(function () { return (i * 17) % 1000 / 1000; }, engine.PLAYABLE_CARDS);
    if (id == null) break;
    drawn.push(id);
}
assert.strictEqual(drawn.length, 550, 'a bot draw stops after the 550 cartelas that exist');
drawn.forEach((id) => {
    assert.ok(id >= 1 && id <= 550, 'bot draw returned cartela ' + id);
});
assert.strictEqual(board.takeRandomFree(function () { return 0.1; }, engine.PLAYABLE_CARDS), null);
assert.strictEqual(board.freeCount(), engine.TOTAL_CARDS - 550, 'cartelas 551-700 stay out of bot hands');

const called = [1, 2, 3, 4, 5];
const claims = engine.collectBingoClaims({
    real: { phone: 'real', isBot: false, ticketsData: [{ id: 12, grid: rowGrid() }] },
    high: { phone: 'bot-high', isBot: true, ticketsData: [{ id: 600, grid: rowGrid() }] },
    edge: { phone: 'bot-550', isBot: true, ticketsData: [{ id: 550, grid: rowGrid() }] },
    over: { phone: 'bot-551', isBot: true, ticketsData: [{ id: 551, grid: rowGrid() }] }
}, called);
assert.deepStrictEqual(claims.map((claim) => claim.ticket.id).sort((a, b) => a - b), [12, 550]);

const kept = engine.dropBotCartelasAboveCap([
    { player: { phone: 'real', isBot: false }, ticket: { id: 12 } },
    { player: { phone: 'bot-high', isBot: true }, ticket: { id: 600 } },
    { player: { phone: 'bot-ok', isBot: true }, ticket: { id: 550 } }
]);
assert.deepStrictEqual(kept.map((winner) => winner.ticket.id), [12, 550]);

const shaped = engine.applyKazenaWinnerShape([], [
    { phone: 'bot-600', isBot: true, ticketsData: [{ id: 600 }] },
    { phone: 'bot-12', isBot: true, ticketsData: [{ id: 600 }, { id: 12 }] },
    { phone: 'real', isBot: false, ticketsData: [{ id: 3 }] }
], { active: true, winners: 2, realSeats: 1, botSeats: 1, realPhones: ['real'] });
assert.deepStrictEqual(shaped.map((winner) => winner.ticket.id), [3, 12]);

const mixed = engine.resolveConcurrentClaims([
    { claimId: 'real:1', player: { phone: 'real', isBot: false, name: 'A' }, ticket: { id: 1, grid: rowGrid() } }
], {
    calledNumbers: called.concat([6, 7, 8, 9, 10, 11, 12, 13, 14]),
    currentTurn: 14,
    numToCall: 5,
    forceWinner: 'mix',
    mixBotCount: 1,
    ticketPrice: 10,
    botPlayers: [
        { name: 'High', phone: 'bot-high', isBot: true, ticketsData: [{ id: 600, grid: rowGrid() }] },
        { name: 'Ok', phone: 'bot-ok', isBot: true, ticketsData: [{ id: 40, grid: rowGrid() }, { id: 601, grid: rowGrid() }] }
    ]
});
const botWins = mixed.winners.filter((winner) => winner.player && winner.player.isBot);
assert.strictEqual(botWins.length, 1);
assert.strictEqual(Number(botWins[0].ticket.id), 40);

const server = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
const picker = server.slice(server.indexOf('function getUnusedFakeTicketId'), server.indexOf('function claimSyntheticBot'));
assert.ok(picker.includes('PLAYABLE_CARDS'));
assert.ok(picker.includes('takeRandomFree(undefined, cap)'));
assert.ok(picker.includes('isPlayableCartela(id)'));
const claim = server.slice(server.indexOf('function claimSyntheticBot'), server.indexOf('function closeBotWinnerKartelas'));
assert.ok(claim.includes('firstPlayableBotTicket'));
assert.ok(claim.includes('isPlayableCartela(tixId)'));
assert.ok(claim.includes('isPlayableCartela(stealthTix.id)'));
const payout = server.slice(server.indexOf('async function declareWinners'), server.indexOf('function resetToWaiting'));
assert.strictEqual(payout.split('dropBotCartelasAboveCap').length - 1, 2);

console.log('ok - bots hold and win only cartelas 1 through 550');
