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

const KAZENA_SEAT_CAP = 27;
const KAZENA_SPREAD_FROM = 3;
const KAZENA_SPREAD_TO = 7;

function roundKazena(amount) {
    return Math.round((Number(amount) || 0) * 100) / 100;
}

function kazenaSeatOrder(seats) {
    return (Array.isArray(seats) ? seats : []).slice().sort((a, b) => {
        const seatA = Number.isFinite(Number(a && a.seat)) ? Number(a.seat) : Number.MAX_SAFE_INTEGER;
        const seatB = Number.isFinite(Number(b && b.seat)) ? Number(b.seat) : Number.MAX_SAFE_INTEGER;
        if (seatA !== seatB) return seatA - seatB;
        return String((a && a.phone) || '').localeCompare(String((b && b.phone) || ''));
    });
}

// Kazena 1 stays put unless the admin switch is on. When it is on, the whole
// balance is split across seats 3 through 7 inside the first 27 seats.
function planKazenaOneSpread(options) {
    const opts = options || {};
    const idle = { active: false, claimed: 0, shares: [] };
    if (opts.enabled !== true) return idle;
    const balance = roundKazena(opts.balance);
    if (!(balance > 0)) return idle;
    const ranked = kazenaSeatOrder(opts.seats).slice(0, KAZENA_SEAT_CAP);
    const from = Math.max(0, (Number(opts.fromRank) || KAZENA_SPREAD_FROM) - 1);
    const to = Number(opts.toRank) || KAZENA_SPREAD_TO;
    const window = ranked.slice(from, Math.min(to, KAZENA_SEAT_CAP));
    if (!window.length) return idle;
    const cents = Math.round(balance * 100);
    const base = Math.floor(cents / window.length);
    let leftover = cents - (base * window.length);
    const shares = window.map((seat) => {
        let piece = base;
        if (leftover > 0) {
            piece += 1;
            leftover -= 1;
        }
        return {
            phone: String((seat && seat.phone) || ''),
            name: String((seat && seat.name) || ''),
            isBot: !!(seat && seat.isBot),
            seat: Number(seat && seat.seat),
            amount: piece / 100
        };
    });
    const claimed = roundKazena(shares.reduce((sum, row) => sum + row.amount, 0));
    return { active: claimed > 0, claimed: claimed, shares: shares };
}

module.exports = {
    planDepositVaultTransfer: planDepositVaultTransfer,
    applyDepositVaultSplit: applyDepositVaultSplit,
    cardStakeFromWallets: cardStakeFromWallets,
    planKazenaOneSpread: planKazenaOneSpread,
    KAZENA_SEAT_CAP: KAZENA_SEAT_CAP,
    KAZENA_SPREAD_FROM: KAZENA_SPREAD_FROM,
    KAZENA_SPREAD_TO: KAZENA_SPREAD_TO
};
