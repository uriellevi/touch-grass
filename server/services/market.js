// קנייה ושחרור של שחקנים. המחיר של שחקן הוא הרמה הכללית שלו.
// team.budget הוא הסכום ההתחלתי ולא משתנה. מה שנשאר מחושב מהסגל הנוכחי.
const { Player, Team } = require('../models');
const { SQUAD_SIZE, GK_IN_SQUAD } = require('../config');
const { isSeasonStarted } = require('./season');

// שגיאה צפויה שחוזרת ללקוח. code קבוע, כדי שהלקוח יוכל להציג הודעה משלו
class MarketError extends Error {
    constructor(status, code, message) {
        super(message);
        this.status = status;
        this.code = code;
    }
}

const sumPrices = (players) => players.reduce((sum, p) => sum + p.overall, 0);
const isGK = (p) => p.position === 'GK';

// המחיר הזול ביותר להשלמת הסגל מהשחקנים הפנויים, או null אם אין מספיק שחקנים
function cheapestCompletion(freePlayers, gkNeeded, outfieldNeeded) {
    const byPrice = freePlayers.slice().sort((a, b) => a.overall - b.overall);
    const gks = byPrice.filter(isGK).slice(0, gkNeeded);
    const outfield = byPrice.filter((p) => !isGK(p)).slice(0, outfieldNeeded);
    if (gks.length < gkNeeded || outfield.length < outfieldNeeded) return null;
    return sumPrices(gks) + sumPrices(outfield);
}

// בודק אם מותר לקנות את השחקן. מחזיר MarketError, או null אם מותר.
// freePlayers: כל השחקנים הפנויים (גם אם השחקן הנקנה ביניהם).
function checkPurchase({ budget, squad, player, freePlayers }) {
    if (squad.length >= SQUAD_SIZE) {
        return new MarketError(409, 'SQUAD_FULL', `Squad already has ${SQUAD_SIZE} players`);
    }

    const newSquad = [...squad, player];
    const gkNeeded = GK_IN_SQUAD - newSquad.filter(isGK).length;
    const slotsLeft = SQUAD_SIZE - newSquad.length;

    if (gkNeeded < 0) {
        return new MarketError(409, 'GK_LIMIT', `Squad already has ${GK_IN_SQUAD} goalkeepers`);
    }
    if (slotsLeft < gkNeeded) {
        return new MarketError(409, 'GK_SLOTS_NEEDED', `The remaining slots are needed for goalkeepers (${GK_IN_SQUAD} in a squad)`);
    }

    const remaining = budget - sumPrices(newSquad);
    if (remaining < 0) {
        return new MarketError(409, 'NOT_ENOUGH_BUDGET', 'Not enough budget for this player');
    }

    const others = freePlayers.filter((p) => String(p._id) !== String(player._id));
    const completion = cheapestCompletion(others, gkNeeded, slotsLeft - gkNeeded);
    if (completion === null || completion > remaining) {
        return new MarketError(409, 'CANNOT_COMPLETE_SQUAD', 'This purchase would not leave enough budget to complete the squad');
    }
    return null;
}

// הפעולות רצות אחת אחרי השנייה, כדי ששתי בקשות במקביל לא יעברו יחד את בדיקת התקציב.
// זה מספיק כל עוד יש תהליך שרת אחד.
let queue = Promise.resolve();
function runExclusive(work) {
    const result = queue.then(work);
    queue = result.catch(() => {});
    return result;
}

async function getSquad(teamId) {
    const [team, players, seasonStarted] = await Promise.all([
        Team.findById(teamId),
        Player.find({ teamId }).sort({ overall: -1 }),
        isSeasonStarted(),
    ]);
    if (!team) throw new MarketError(404, 'TEAM_NOT_FOUND', 'Team not found');

    return {
        team: { _id: team._id, name: team.name },
        players,
        squadSize: SQUAD_SIZE,
        budget: team.budget,
        remainingBudget: team.budget - sumPrices(players),
        seasonStarted,
    };
}

async function assertMarketOpen() {
    if (await isSeasonStarted()) {
        throw new MarketError(409, 'SEASON_STARTED', 'Squads are locked, the season has started');
    }
}

// מעביר שחקן מ-from ל-to רק אם הוא עדיין ב-from. מחזיר האם ההעברה קרתה
async function movePlayer(playerId, from, to) {
    const result = await Player.updateOne({ _id: playerId, teamId: from }, { teamId: to });
    return result.modifiedCount === 1;
}

function buyPlayer(teamId, playerId) {
    return runExclusive(async () => {
        await assertMarketOpen();

        const [team, player, squad, freePlayers] = await Promise.all([
            Team.findById(teamId),
            Player.findById(playerId),
            Player.find({ teamId }),
            Player.find({ teamId: null }),
        ]);
        if (!team) throw new MarketError(404, 'TEAM_NOT_FOUND', 'Team not found');
        if (!player) throw new MarketError(404, 'PLAYER_NOT_FOUND', 'Player not found');

        const taken = () => new MarketError(409, 'PLAYER_TAKEN', 'Player is not a free agent');
        if (player.teamId) throw taken();

        const error = checkPurchase({ budget: team.budget, squad, player, freePlayers });
        if (error) throw error;

        if (!(await movePlayer(playerId, null, teamId))) throw taken();
        try {
            await Team.updateOne({ _id: teamId }, { $addToSet: { playerIds: playerId } });
        } catch (err) {
            await movePlayer(playerId, teamId, null); // ביטול, כדי ששני האוספים יישארו תואמים
            throw err;
        }
        return getSquad(teamId);
    });
}

function releasePlayer(teamId, playerId) {
    return runExclusive(async () => {
        await assertMarketOpen();

        if (!(await movePlayer(playerId, teamId, null))) {
            throw new MarketError(404, 'PLAYER_NOT_IN_SQUAD', 'Player is not in your squad');
        }
        try {
            await Team.updateOne({ _id: teamId }, { $pull: { playerIds: playerId } });
        } catch (err) {
            await movePlayer(playerId, null, teamId);
            throw err;
        }
        return getSquad(teamId);
    });
}

module.exports = { MarketError, checkPurchase, getSquad, buyPlayer, releasePlayer };
