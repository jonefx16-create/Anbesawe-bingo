'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const engine = require('./index');

const CAP = 550;
const board = engine.createCardBoard(engine.TOTAL_CARDS);
const drawn = [];
for (let i = 0; i < 700; i++) {
    const id = board.takeRandomFree(function () { return (i * 17) % 1000 / 1000; }, CAP);
    if (id == null) break;
    drawn.push(id);
}

assert.strictEqual(drawn.length, CAP);
drawn.forEach((id) => {
    assert.ok(Number.isInteger(id) && id >= 1 && id <= CAP, 'bot cartela ' + id + ' is above 550');
});
assert.strictEqual(board.takeRandomFree(function () { return 0; }, CAP), null);
assert.ok(drawn.indexOf(600) === -1);
assert.ok(drawn.indexOf(551) === -1);
assert.ok(drawn.indexOf(550) !== -1);

const server = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
const picker = server.slice(server.indexOf('function getUnusedFakeTicketId'), server.indexOf('function claimSyntheticBot'));
assert.ok(picker.includes('const cap = 550'));
assert.ok(picker.includes('takeRandomFree(undefined, cap)'));
assert.ok(picker.includes('id > cap'));
assert.strictEqual(server.split('getUnusedFakeTicketId(').length - 1, 4);

console.log('ok - bots pick cartelas 1 through 550 only');
