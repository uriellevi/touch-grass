const express = require('express');
const mongoose = require('mongoose');
const { PlayerStat } = require('../models');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// סך הכול של שורות סטטיסטיקה
function sumStats(rows) {
    return rows.reduce(
        (t, r) => ({
            games: t.games + 1,
            minutes: t.minutes + r.minutes,
            goals: t.goals + r.goals,
            assists: t.assists + r.assists,
            yellowCards: t.yellowCards + r.cards.yellow,
            redCards: t.redCards + r.cards.red,
        }),
        { games: 0, minutes: 0, goals: 0, assists: 0, yellowCards: 0, redCards: 0 }
    );
}

// GET /api/stats/me — הסטטיסטיקות של השחקן המחובר: סך הכול ושורה לכל משחק
// (לפי האפיון, שחקן רואה רק את הסטטיסטיקות של עצמו)
router.get('/me', requireAuth, requireRole('player'), async (req, res) => {
    try {
        const rows = await PlayerStat.find({ playerId: req.user.playerId })
            .populate({
                path: 'gameId',
                select: 'round date homeTeam awayTeam score',
                populate: { path: 'homeTeam awayTeam', select: 'name' },
            })
            .lean();

        rows.sort((a, b) => new Date(a.gameId?.date) - new Date(b.gameId?.date));
        res.json({ totals: sumStats(rows), games: rows });
    } catch (err) {
        console.error('Error fetching player stats:', err);
        res.status(500).json({ message: 'Failed to fetch stats' });
    }
});

// GET /api/stats/games/:gameId — הסטטיסטיקות של כל השחקנים במשחק שהסתיים
router.get('/games/:gameId', async (req, res) => {
    try {
        const { gameId } = req.params;
        if (!mongoose.isValidObjectId(gameId)) {
            return res.status(400).json({ message: 'Invalid game ID format' });
        }

        const rows = await PlayerStat.find({ gameId })
            .populate('playerId', 'name position teamId')
            .sort({ goals: -1, assists: -1 });

        res.json(rows);
    } catch (err) {
        console.error('Error fetching game stats:', err);
        res.status(500).json({ message: 'Failed to fetch stats' });
    }
});

module.exports = router;
