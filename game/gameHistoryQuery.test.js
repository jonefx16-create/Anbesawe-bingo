'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const server = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
const historyRoute = server.slice(
    server.indexOf("app.post('/api/admin/history'"),
    server.indexOf("app.post('/api/admin/history-detail'")
);

assert.ok(historyRoute.indexOf('winnerHistoryClause') === -1);
assert.ok(historyRoute.indexOf('humanPlayedHistoryClause') === -1);
assert.ok(historyRoute.indexOf('userWinnerHistoryClause') === -1);
assert.ok(historyRoute.indexOf('estimatedDocumentCount') !== -1, 'winners history counts bot-alone wins with the rest');

const createAt = server.indexOf('GameHistory.create');
assert.ok(createAt !== -1);
assert.ok(server.slice(Math.max(0, createAt - 300), createAt).indexOf('rosterHasHuman') === -1, 'a bot-alone win is still saved');
assert.ok(server.indexOf('pruneBotOnlyHistory') === -1, 'saved bot-alone wins are not deleted');

const financeRoute = server.slice(
    server.indexOf("app.post('/api/admin/finance-stats'"),
    server.indexOf("app.post('/api/admin/users'")
);
assert.ok(financeRoute.indexOf('roundFinanceFigures') !== -1, 'finance totals skip bot-only pots');
assert.ok(financeRoute.indexOf('totalWinnings: { $sum: "$prize" }') === -1);

const q = require('./gameHistoryQuery');
const botRound = {
    prize: 952,
    adminProfit: 40,
    winnerPayout: 952,
    winnerPhone: '0900000001',
    playersData: [
        { phone: '0900000001', isBot: true },
        { phone: '0900000002', isBot: true }
    ]
};
const botWonWithPlayer = {
    prize: 300,
    adminProfit: 15,
    winnerPayout: 300,
    winnerPhone: '0900000001',
    playersData: [
        { phone: '0911000001', isBot: false },
        { phone: '0900000001', isBot: true }
    ]
};
const userWin = {
    prize: 500,
    adminProfit: 20,
    winnerPayout: 250,
    winnerPhoneList: ['0911000001', '0900000002'],
    playersData: [
        { phone: '0911000001', isBot: false },
        { phone: '0900000002', isBot: true }
    ]
};
assert.deepStrictEqual(q.roundFinanceFigures(botRound), { payout: 0, profit: 0, botOnly: true });
assert.deepStrictEqual(q.roundFinanceFigures(botWonWithPlayer), { payout: 0, profit: 15, botOnly: false });
assert.deepStrictEqual(q.roundFinanceFigures(userWin), { payout: 250, profit: 20, botOnly: false });

console.log('winners history keeps bot-alone wins');
