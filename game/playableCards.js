'use strict';

/** Cartelas the live game deals. The catalog has more patterns; these are the ones in play. */
const PLAYABLE_CARDS = 550;

function isPlayableCartela(id) {
    const n = Number(id);
    return Number.isInteger(n) && n >= 1 && n <= PLAYABLE_CARDS;
}

function firstPlayableBotTicket(player) {
    const tickets = (player && player.ticketsData) || [];
    for (let i = 0; i < tickets.length; i++) {
        if (isPlayableCartela(tickets[i] && tickets[i].id)) return tickets[i];
    }
    return null;
}

// A real winner stays. A bot winner stays only on cartela 1..550.
function dropBotCartelasAboveCap(winners) {
    return (winners || []).filter((winner) => {
        const player = winner && winner.player;
        if (!player || !player.isBot) return true;
        return isPlayableCartela(winner.ticket && winner.ticket.id);
    });
}

module.exports = {
    PLAYABLE_CARDS,
    isPlayableCartela,
    firstPlayableBotTicket,
    dropBotCartelasAboveCap
};
