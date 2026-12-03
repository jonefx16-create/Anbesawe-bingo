'use strict';

/**
 * Deposit split into the house wallet and the three vaults.
 * The casino switch does not apply here. Every deposit uses the admin
 * percents: Vault 2 and Vault 3 take their rates, Vault 1 takes the
 * remainder after the admin cut, and the Vault 1 + Vault 3 pair is recorded
 * on the transferred counter. Nothing from a deposit is blocked.
 */
function planDepositVaultTransfer(amount, settings) {
    settings = settings || {};
    const actual = Number(amount) || 0;
    const adminRate = settings.adminProfitPercent || 30;
    const vaultTwoRate = settings.vaultTwoPercent !== undefined ? Number(settings.vaultTwoPercent) : 10;
    const vaultThreeRate = settings.vaultThreePercent !== undefined ? Number(settings.vaultThreePercent) : 10;
    const adminCut = actual * (adminRate / 100);
    const vaultTwoCut = actual * (vaultTwoRate / 100);
    const vaultThreeCut = actual * (vaultThreeRate / 100);
    const vaultOneCut = actual - adminCut - vaultTwoCut - vaultThreeCut;
    return {
        allow: true,
        adminCut: adminCut,
        vaultOneCut: vaultOneCut,
        vaultTwoCut: vaultTwoCut,
        vaultThreeCut: vaultThreeCut,
        transferred: vaultOneCut + vaultThreeCut,
        blocked: 0,
        mainWalletCut: adminCut
    };
}

/**
 * Apply one deposit to the vault balances and the transferred ledger.
 * The blocked counter is left unchanged. The casino switch is ignored.
 */
function applyDepositVaultSplit(state, amount, settings) {
    const plan = planDepositVaultTransfer(amount, settings);
    const current = state || {};
    const inc = {
        vaultTwoBalance: plan.vaultTwoCut,
        vaultTransferredAmount: plan.transferred,
        vaultBlockedAmount: plan.blocked
    };
    if (plan.vaultOneCut) inc.virtualPrizePool = plan.vaultOneCut;
    if (plan.vaultThreeCut) inc.vaultThreeBalance = plan.vaultThreeCut;
    return {
        plan: plan,
        inc: inc,
        next: {
            virtualPrizePool: (Number(current.virtualPrizePool) || 0) + plan.vaultOneCut,
            vaultTwoBalance: (Number(current.vaultTwoBalance) || 0) + plan.vaultTwoCut,
            vaultThreeBalance: (Number(current.vaultThreeBalance) || 0) + plan.vaultThreeCut,
            vaultTransferredAmount: (Number(current.vaultTransferredAmount) || 0) + plan.transferred,
            vaultBlockedAmount: (Number(current.vaultBlockedAmount) || 0) + plan.blocked,
            dailyHouseProfit: (Number(current.dailyHouseProfit) || 0) + plan.mainWalletCut
        }
    };
}

/**
 * How a card purchase may draw on the two wallets.
 * Play balance is used first. A shortfall comes from the main wallet in
 * either switch position. While the switch is on, that main-wallet amount
 * enters Vault 1 and Vault 3. While it is off, the same amount is blocked
 * and does not enter those vaults.
 */
function cardStakeFromWallets(playBalance, mainBalance, betAmount, transferEnabled) {
    const bet = Number(betAmount) || 0;
    const play = Math.max(0, Number(playBalance) || 0);
    const main = Math.max(0, Number(mainBalance) || 0);
    const allowMain = transferEnabled !== false;
    const available = play + main;
    if (!(bet > 0) || available + 1e-9 < bet) {
        return { ok: false, allowMain: allowMain, blocked: false, playDeducted: 0, mainDeducted: 0 };
    }
    const playDeducted = Math.min(play, bet);
    const mainDeducted = Number((bet - playDeducted).toFixed(2));
    return {
        ok: true,
        allowMain: allowMain,
        blocked: !allowMain && mainDeducted > 0,
        playDeducted: playDeducted,
        mainDeducted: mainDeducted
    };
}

const KAZENA_MAX_WINNERS = 7;
const KAZENA_SOLO_CHANCE = 0.30;

function roundKazena(amount) {
    return Math.round((Number(amount) || 0) * 100) / 100;
}

// While Kazena 1 is on and still has money, a round is sometimes one winner
// and otherwise a split of 2 to 7. Each seat follows the room: a real player
// and a bot are both eligible, in proportion to who is seated.
function planKazenaWinnerShape(options) {
    const opts = options || {};
    const idle = { active: false, winners: 0, realSeats: 0, botSeats: 0 };
    if (opts.enabled !== true) return idle;
    if (!(Number(opts.balance) > 0)) return idle;
    const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    const realCount = Math.max(0, Math.floor(Number(opts.realCount) || 0));
    const botCount = Math.max(0, Math.floor(Number(opts.botCount) || 0));
    if (realCount + botCount <= 0) return idle;
    const solo = rng() < KAZENA_SOLO_CHANCE;
    let count = solo ? 1 : (2 + Math.floor(rng() * (KAZENA_MAX_WINNERS - 1)));
    count = Math.min(count, realCount + botCount, KAZENA_MAX_WINNERS);
    let realSeats = 0;
    let botSeats = 0;
    for (let i = 0; i < count; i++) {
        const realsLeft = realCount - realSeats;
        const botsLeft = botCount - botSeats;
        if (realsLeft <= 0) botSeats += 1;
        else if (botsLeft <= 0) realSeats += 1;
        else if (rng() < realsLeft / (realsLeft + botsLeft)) realSeats += 1;
        else botSeats += 1;
    }
    return { active: true, winners: realSeats + botSeats, realSeats: realSeats, botSeats: botSeats };
}

// Derash is split across the winners. Kazena 1 pays only the real credits,
// and only up to the balance still in the vault. Bot shares deduct nothing.
function planKazenaRealDeduction(options) {
    const opts = options || {};
    const balance = roundKazena(opts.balance);
    const idle = { active: false, deducted: 0, balance: balance, share: 0, realCredits: [], botDeducted: 0 };
    if (opts.enabled !== true || !(balance > 0)) return idle;
    const winners = Math.max(0, Math.floor(Number(opts.winners) || 0));
    const realSeats = Math.max(0, Math.floor(Number(opts.realSeats) || 0));
    const derash = roundKazena(opts.derash);
    const share = winners > 0 && derash > 0 ? Number((derash / winners).toFixed(2)) : 0;
    if (realSeats <= 0 || winners <= 0 || !(share > 0)) {
        return { active: true, deducted: 0, balance: balance, share: share, realCredits: [], botDeducted: 0 };
    }
    const wantedCents = Math.round(share * 100) * realSeats;
    const deductCents = Math.min(Math.round(balance * 100), wantedCents);
    const base = Math.floor(deductCents / realSeats);
    let leftover = deductCents - (base * realSeats);
    const realCredits = [];
    for (let i = 0; i < realSeats; i++) {
        let piece = base;
        if (leftover > 0) {
            piece += 1;
            leftover -= 1;
        }
        realCredits.push(piece / 100);
    }
    const deducted = roundKazena(realCredits.reduce((sum, amount) => sum + amount, 0));
    return {
        active: true,
        deducted: deducted,
        balance: roundKazena(balance - deducted),
        share: share,
        realCredits: realCredits,
        botDeducted: 0
    };
}

// Keep winners already on the list. Fill toward the planned mix, up to 7.
function applyKazenaWinnerShape(winners, roster, shape) {
    if (!shape || shape.active !== true) return (winners || []).slice();
    const list = (winners || []).slice();
    const usedPhones = new Set();
    const usedTickets = new Set();
    list.forEach((winner) => {
        const phone = winner && winner.player ? winner.player.phone : winner && winner.phone;
        if (phone != null) usedPhones.add(String(phone));
        const id = Number(winner && winner.ticket && winner.ticket.id);
        if (Number.isFinite(id)) usedTickets.add(id);
    });
    function isBot(winner) {
        if (winner && winner.player) return !!winner.player.isBot;
        return !!(winner && winner.isBot);
    }
    function addKind(wantBot, need) {
        if (!(need > 0)) return;
        const pool = roster || [];
        for (let i = 0; i < pool.length && need > 0 && list.length < KAZENA_MAX_WINNERS; i++) {
            const player = pool[i];
            if (!player || !!player.isBot !== wantBot) continue;
            if (usedPhones.has(String(player.phone))) continue;
            const tickets = player.ticketsData || [];
            let ticket = null;
            for (let t = 0; t < tickets.length; t++) {
                const id = Number(tickets[t] && tickets[t].id);
                if (Number.isFinite(id) && usedTickets.has(id)) continue;
                ticket = tickets[t];
                break;
            }
            if (!ticket) continue;
            usedPhones.add(String(player.phone));
            const id = Number(ticket.id);
            if (Number.isFinite(id)) usedTickets.add(id);
            list.push({ player: player, ticket: ticket, kazenaSeat: true });
            need -= 1;
        }
    }
    const haveReal = list.filter((winner) => !isBot(winner)).length;
    const haveBot = list.filter((winner) => isBot(winner)).length;
    addKind(false, Math.max(0, (Number(shape.realSeats) || 0) - haveReal));
    addKind(true, Math.max(0, (Number(shape.botSeats) || 0) - haveBot));
    return list.slice(0, KAZENA_MAX_WINNERS);
}

module.exports = {
    planDepositVaultTransfer: planDepositVaultTransfer,
    applyDepositVaultSplit: applyDepositVaultSplit,
    cardStakeFromWallets: cardStakeFromWallets,
    planKazenaWinnerShape: planKazenaWinnerShape,
    planKazenaRealDeduction: planKazenaRealDeduction,
    applyKazenaWinnerShape: applyKazenaWinnerShape,
    KAZENA_MAX_WINNERS: KAZENA_MAX_WINNERS,
    KAZENA_SOLO_CHANCE: KAZENA_SOLO_CHANCE
};
