const express = require('express');
const mongoose = require('mongoose');
const { Game, Player } = require('../models');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateLineup } = require('../services/lineup');
const { TACTICS } = require('../config');

const router = express.Router();

const TEAM_FIELDS = 'name';
const REFEREE_FIELDS = 'name strictness';
const PLAYER_FIELDS = 'name position overall';

// לפני המשחק לא חושפים הרכבים וטקטיקות, כדי שאף מאמן לא יראה את של היריב
function toPublicGame(game) {
    const obj = game.toObject();
    if (obj.status !== 'finished') {
        delete obj.lineups;
        delete obj.tactics;
        delete obj.events;
    }
    return obj;
}

// GET /api/games — כל משחקי העונה, לפי מחזור ותאריך
// אפשר לסנן: ?teamId=<id> או ?round=3
router.get('/', async (req, res) => {
    try {
        const { teamId, round } = req.query;
        const filter = {};
        if (teamId) {
            if (!mongoose.isValidObjectId(teamId)) {
                return res.status(400).json({ message: 'Invalid teamId format' });
            }
            filter.$or = [{ homeTeam: teamId }, { awayTeam: teamId }];
        }
        if (round) filter.round = Number(round);

        const games = await Game.find(filter)
            .select('-events -lineups')
            .sort({ round: 1, date: 1 })
            .populate('homeTeam awayTeam', TEAM_FIELDS)
            .populate('refereeId', REFEREE_FIELDS);

        res.json(games.map(toPublicGame));
    } catch (err) {
        console.error('Error fetching games:', err);
        res.status(500).json({ message: 'Failed to fetch games' });
    }
});

// GET /api/games/:id — משחק אחד. אחרי המשחק כולל הרכבים, טקטיקות ואירועים עם שמות השחקנים
router.get('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({ message: 'Invalid game ID format' });
        }

        const game = await Game.findById(id)
            .populate('homeTeam awayTeam', TEAM_FIELDS)
            .populate('refereeId', REFEREE_FIELDS)
            .populate('lineups.home.starters lineups.home.bench lineups.away.starters lineups.away.bench', PLAYER_FIELDS)
            .populate('events.playerId events.relatedPlayerId', 'name');

        if (!game) {
            return res.status(404).json({ message: 'Game not found' });
        }

        res.json(toPublicGame(game));
    } catch (err) {
        console.error('Error fetching game:', err);
        res.status(500).json({ message: 'Failed to fetch game' });
    }
});

// מוצא את המשחק ובודק שהקבוצה של המאמן משחקת בו. מחזיר { game, side } או שולח שגיאה
async function loadCoachGame(req, res) {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
        res.status(400).json({ message: 'Invalid game ID format' });
        return null;
    }

    const game = await Game.findById(id);
    if (!game) {
        res.status(404).json({ message: 'Game not found' });
        return null;
    }

    const teamId = String(req.user.teamId);
    const side = String(game.homeTeam) === teamId ? 'home' : String(game.awayTeam) === teamId ? 'away' : null;
    if (!side) {
        res.status(403).json({ message: 'Your team does not play in this game' });
        return null;
    }

    return { game, side };
}

// GET /api/games/:id/lineup — ההרכב והטקטיקה של הקבוצה של המאמן במשחק הזה.
// אם עוד לא נשמר הרכב, מחזיר את ההרכב מהמשחק הקודם כהצעה (source: 'previous').
router.get('/:id/lineup', requireAuth, requireRole('coach'), async (req, res) => {
    try {
        const found = await loadCoachGame(req, res);
        if (!found) return;
        const { game, side } = found;

        let lineup = game.lineups[side];
        let tactic = game.tactics[side];
        let source = lineup.starters.length > 0 ? 'saved' : 'none';

        if (source === 'none') {
            const previous = await Game.findOne({
                status: 'finished',
                date: { $lt: game.date },
                $or: [{ homeTeam: req.user.teamId }, { awayTeam: req.user.teamId }],
            }).sort({ date: -1 });

            if (previous) {
                const prevSide = String(previous.homeTeam) === String(req.user.teamId) ? 'home' : 'away';
                lineup = previous.lineups[prevSide];
                tactic = previous.tactics[prevSide];
                source = 'previous';
            }
        }

        res.json({
            gameId: game._id,
            side,
            status: game.status,
            starters: lineup.starters,
            bench: lineup.bench,
            tactic: tactic || null,
            source,
        });
    } catch (err) {
        console.error('Error fetching lineup:', err);
        res.status(500).json({ message: 'Failed to fetch lineup' });
    }
});

// PUT /api/games/:id/lineup — שמירת הרכב וטקטיקה למשחק עתידי
// גוף: { starters: [6 מזהים, בדיוק שוער אחד], bench: [עד 3 מזהים לפי סדר], tactic }
router.put('/:id/lineup', requireAuth, requireRole('coach'), async (req, res) => {
    try {
        const found = await loadCoachGame(req, res);
        if (!found) return;
        const { game, side } = found;

        if (game.status !== 'scheduled') {
            return res.status(409).json({ message: 'The game has already been played' });
        }

        const { starters, bench = [], tactic } = req.body || {};
        if (!TACTICS.includes(tactic)) {
            return res.status(400).json({ message: 'Tactic must be attacking, balanced or defensive' });
        }
        if ([...(starters || []), ...bench].some((id) => !mongoose.isValidObjectId(id))) {
            return res.status(400).json({ message: 'Invalid player ID format' });
        }

        const teamPlayers = await Player.find({ teamId: req.user.teamId });
        const error = validateLineup(teamPlayers, starters, bench);
        if (error) {
            return res.status(400).json({ message: error });
        }

        // התנאי על status מונע שמירה אם המשחק התחיל לרוץ בינתיים
        const updated = await Game.findOneAndUpdate(
            { _id: game._id, status: 'scheduled' },
            {
                $set: {
                    [`lineups.${side}`]: { starters, bench },
                    [`tactics.${side}`]: tactic,
                },
            },
            { returnDocument: 'after' }
        );
        if (!updated) {
            return res.status(409).json({ message: 'The game has already been played' });
        }

        res.json({
            gameId: updated._id,
            side,
            status: updated.status,
            starters: updated.lineups[side].starters,
            bench: updated.lineups[side].bench,
            tactic: updated.tactics[side],
            source: 'saved',
        });
    } catch (err) {
        console.error('Error saving lineup:', err);
        res.status(500).json({ message: 'Failed to save lineup' });
    }
});

module.exports = router;
