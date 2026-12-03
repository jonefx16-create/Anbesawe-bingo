'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const q = require('./gameHistoryQuery');

assert.deepStrictEqual(q.humanPlayedHistoryClause(), {
    playersData: { $elemMatch: { isBot: { $ne: true } } }
});

const botOnly = q.botOnlyHistoryClause();
assert.deepStrictEqual(botOnly['playersData.0'], { $exists: true });
assert.ok(botOnly.playersData.$not.$elemMatch);

assert.strictEqual(q.rosterHasHuman({
    a: { phone: '0911000001', isBot: false },
    b: { phone: '0900000001', isBot: true }
}), true);
assert.strictEqual(q.rosterHasHuman({
    b: { phone: '0900000001', isBot: true },
    c: { phone: '0900000002', isBot: true }
}), false);
assert.strictEqual(q.rosterHasHuman([
    { player: { phone: '0911000001', isBot: false } }
]), true);
assert.strictEqual(q.rosterHasHuman([
    { player: { phone: '0900000001', isBot: true } }
]), false);
assert.strictEqual(q.rosterHasHuman([{ phone: '0911222333' }]), true);
assert.strictEqual(q.rosterHasHuman([]), false);
assert.strictEqual(q.rosterHasHuman(null), false);

const server = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
const historyRoute = server.slice(
    server.indexOf("app.post('/api/admin/history'"),
    server.indexOf("app.post('/api/admin/history-detail'")
);
assert.ok(historyRoute.indexOf('winnerHistoryClause') !== -1, 'winners history must drop rounds a bot won');
assert.ok(historyRoute.indexOf('countDocuments') !== -1);
assert.ok(historyRoute.indexOf('estimatedDocumentCount') === -1, 'an unfiltered estimate counts bot-only rounds');

const listed = q.winnerHistoryClause();
assert.strictEqual(listed.$and.length, 2);
assert.deepStrictEqual(listed.$and[0], q.humanPlayedHistoryClause());
assert.ok(listed.$and[1].$expr);
const botWon = {
    winnerPhone: '0900000001',
    playersData: [
        { phone: '0911000001', isBot: false },
        { phone: '0900000001', isBot: true }
    ]
};
assert.strictEqual(q.gameHasUserWinner(botWon), false);
const userWon = {
    winnerPhone: '0911000001, 0900000001',
    playersData: botWon.playersData
};
assert.deepStrictEqual(q.userWinnerPhones(userWon), ['0911000001']);

const createAt = server.indexOf('GameHistory.create');
assert.ok(createAt !== -1);
assert.ok(server.slice(Math.max(0, createAt - 500), createAt).indexOf('rosterHasHuman') !== -1);
assert.ok(server.indexOf('pruneBotOnlyHistory') !== -1);
assert.ok(server.indexOf('botOnlyHistoryClause') !== -1);

console.log('game history query ok');
