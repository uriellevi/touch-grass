// הרצת משחק: בוחר הרכבים, מריץ את המנוע, ושומר תוצאה, אירועים, פציעות וסטטיסטיקות.
const mongoose = require('mongoose');
const { Game, Player, Referee, PlayerStat } = require('../models');
const { simulateMatch, MATCH_DURATION } = require('../engine');
const { buildLineup } = require('./lineup');
const { rand } = require('../utils/playerGenerator');
const { DEFAULT_TACTIC, INJURY_GAMES } = require('../config');

const idStr = (id) => (id ? String(id) : null);

// ההרכב והטקטיקה של הקבוצה מהמשחק האחרון שלה שהסתיים
async function findPreviousLineup(teamId) {
    const last = await Game.findOne({
        status: 'finished',
        $or: [{ homeTeam: teamId }, { awayTeam: teamId }],
    }).sort({ date: -1 });

    if (!last) return null;
    const side = idStr(last.homeTeam) === idStr(teamId) ? 'home' : 'away';
    return { lineup: last.lineups[side], tactic: last.tactics[side] };
}

// ההרכב שהמשחק ירוץ איתו: ההרכב השמור, אחרת ההרכב האחרון, אחרת בחירה אוטומטית
async function resolveSide(game, side, teamPlayers) {
    const saved = game.lineups[side];
    const hasSaved = saved && saved.starters && saved.starters.length > 0;
    const previous = hasSaved ? null : await findPreviousLineup(game[side === 'home' ? 'homeTeam' : 'awayTeam']);

    const candidate = hasSaved ? saved : previous?.lineup || {};
    const tactic = game.tactics[side] || previous?.tactic || DEFAULT_TACTIC;
    return { ...buildLineup(teamPlayers, candidate), tactic };
}

// מחשב שורת סטטיסטיקה לכל שחקן ששיחק, מתוך ההרכב ורשימת האירועים
function buildPlayerStats(gameId, lineups, events) {
    const stats = new Map();
    const row = (playerId) => {
        const key = idStr(playerId);
        if (!stats.has(key)) {
            stats.set(key, {
                playerId, gameId, entry: null, exit: null,
                goals: 0, assists: 0, cards: { yellow: 0, red: 0 }, injured: false,
            });
        }
        return stats.get(key);
    };
    const leave = (playerId, minute) => {
        const r = row(playerId);
        if (r.exit === null) r.exit = minute;
    };

    for (const side of ['home', 'away']) {
        for (const p of lineups[side].starters) row(p).entry = 0;
    }

    for (const e of events) {
        switch (e.type) {
            case 'goal':
                row(e.playerId).goals++;
                if (e.relatedPlayerId) row(e.relatedPlayerId).assists++;
                break;
            case 'yellow_card':
                row(e.playerId).cards.yellow++;
                break;
            case 'red_card':
                row(e.playerId).cards.red = 1;
                leave(e.playerId, e.minute);
                break;
            case 'injury':
                row(e.playerId).injured = true;
                leave(e.playerId, e.minute);
                break;
            case 'substitution':
                leave(e.playerId, e.minute);
                if (e.relatedPlayerId) row(e.relatedPlayerId).entry = e.minute;
                break;
        }
    }

    return [...stats.values()]
        .filter((r) => r.entry !== null) // רק מי שעלה למגרש
        .map(({ entry, exit, ...r }) => ({ ...r, minutes: Math.max(0, (exit ?? MATCH_DURATION) - entry) }));
}

// מריץ את work בטרנזקציה אם המסד תומך בזה (Atlas). MongoDB מקומי רגיל לא תומך,
// ואז הפעולות רצות אחת אחרי השנייה, בלי session.
async function inTransaction(work) {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    const supported = Boolean(hello.setName) || hello.msg === 'isdbgrid';
    if (!supported) return work(undefined);

    const session = await mongoose.startSession();
    try {
        await session.withTransaction(() => work(session));
    } finally {
        await session.endSession();
    }
}

// מריץ משחק אחד ושומר הכול יחד. מחזיר את המשחק המעודכן, או null אם כבר רץ.
async function runGame(gameId) {
    const game = await Game.findById(gameId);
    if (!game || game.status !== 'scheduled') return null;

    const [homePlayers, awayPlayers, referee] = await Promise.all([
        Player.find({ teamId: game.homeTeam }),
        Player.find({ teamId: game.awayTeam }),
        Referee.findById(game.refereeId),
    ]);

    const home = await resolveSide(game, 'home', homePlayers);
    const away = await resolveSide(game, 'away', awayPlayers);

    if (home.starters.length === 0 || away.starters.length === 0) {
        throw new Error(`Game ${game._id}: a team has no fit players`);
    }

    // המנוע לוקח את השוער הראשון ברשימה, ועוד 5 שחקנים אחריו, והשאר ספסל לפי הסדר
    const result = simulateMatch(
        { _id: game.homeTeam, name: 'home', players: [...home.starters, ...home.bench] },
        { _id: game.awayTeam, name: 'away', players: [...away.starters, ...away.bench] },
        { referee: referee || undefined, isTeamAHome: true, tacticA: home.tactic, tacticB: away.tactic }
    );

    const events = result.events
        .filter((e) => e.playerId)
        .map((e) => ({
            minute: e.minute,
            teamId: e.teamId,
            type: e.type,
            playerId: e.playerId,
            relatedPlayerId: e.relatedPlayerId || null,
        }));

    const lineups = {
        home: { starters: home.starters.map((p) => p._id), bench: home.bench.map((p) => p._id) },
        away: { starters: away.starters.map((p) => p._id), bench: away.bench.map((p) => p._id) },
    };
    const stats = buildPlayerStats(game._id, lineups, events);

    // מי שהיה פצוע לפני המשחק פספס אותו, ולכן יורד לו משחק אחד מהפציעה
    const injuredBefore = [...homePlayers, ...awayPlayers].filter((p) => p.injuredGames > 0).map((p) => p._id);
    const newlyInjured = events.filter((e) => e.type === 'injury').map((e) => e.playerId);

    try {
        await inTransaction(async (session) => {
            // העדכון מותנה ב-status, ולכן משחק לא יכול לרוץ פעמיים
            const updated = await Game.updateOne(
                { _id: game._id, status: 'scheduled' },
                {
                    status: 'finished',
                    score: { home: result.scoreA, away: result.scoreB },
                    lineups,
                    tactics: { home: home.tactic, away: away.tactic },
                    events,
                },
                { session }
            );
            if (updated.modifiedCount === 0) {
                throw new Error('Game already ran');
            }

            if (injuredBefore.length > 0) {
                await Player.updateMany({ _id: { $in: injuredBefore } }, { $inc: { injuredGames: -1 } }, { session });
            }
            for (const playerId of newlyInjured) {
                await Player.updateOne(
                    { _id: playerId },
                    { injuredGames: rand(INJURY_GAMES.min, INJURY_GAMES.max) },
                    { session }
                );
            }

            if (stats.length > 0) {
                await PlayerStat.bulkWrite(
                    stats.map((s) => ({
                        replaceOne: {
                            filter: { playerId: s.playerId, gameId: s.gameId },
                            replacement: s,
                            upsert: true,
                        },
                    })),
                    { session }
                );
            }
        });
    } catch (err) {
        if (err.message === 'Game already ran') return null;
        throw err;
    }

    return Game.findById(game._id);
}

// מריץ את המשחקים שהגיע זמנם, לפי סדר התאריכים. השרת קורא לה כל דקה
async function runDueGames({ log = console.log } = {}) {
    const filter = { status: 'scheduled', date: { $lte: new Date() } };

    const games = await Game.find(filter).sort({ date: 1 }).select('_id');
    let ran = 0;
    for (const { _id } of games) {
        let game = null;
        try {
            game = await runGame(_id);
        } catch (err) {
            // תקלה במשחק אחד לא עוצרת את האחרים. הוא ינסה שוב בבדיקה הבאה
            console.error(`Error running game ${_id}:`, err.message);
        }
        if (game) {
            ran++;
            log(`Game ${game._id} (round ${game.round}) finished ${game.score.home}-${game.score.away}`);
        }
    }
    return ran;
}

module.exports = { runGame, runDueGames, buildPlayerStats };
