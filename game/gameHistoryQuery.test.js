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

console.log('winners history keeps bot-alone wins');
