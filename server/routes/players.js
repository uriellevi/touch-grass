const express = require('express');
const mongoose = require('mongoose');
const { Player } = require('../models');

const router = express.Router();

// GET /api/players — שליפת שחקנים עם סינון אופציונלי
// דוגמאות:
//   /api/players
//   /api/players?freeAgents=true
//   /api/players?position=MID
//   /api/players?freeAgents=true&position=GK
//   /api/players?teamId=<id>
router.get('/', async (req, res) => {
    try {
        const { freeAgents, position, teamId } = req.query;
        const filter = {};

        if (freeAgents === 'true') {
            filter.teamId = null;
        } else if (teamId) {
            if (!mongoose.isValidObjectId(teamId)) {
                return res.status(400).json({ message: 'Invalid teamId format' });
            }
            filter.teamId = teamId;
        }

        if (position) {
            const validPositions = ['GK', 'DEF', 'MID', 'FWD'];
            const upperPos = position.toUpperCase();
            if (!validPositions.includes(upperPos)) {
                return res.status(400).json({ message: 'Invalid position. Use GK, DEF, MID, or FWD' });
            }
            filter.position = upperPos;
        }

        const players = await Player.find(filter).sort({ overall: -1 });
        res.json(players);
    } catch (err) {
        console.error('Error fetching players:', err);
        res.status(500).json({ message: 'Failed to fetch players' });
    }
});

// GET /api/players/:id — שליפת שחקן ספציפי לפי ID
router.get('/:id', async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({ message: 'Invalid player ID format' });
        }

        const player = await Player.findById(id).populate('teamId', 'name budget');

        if (!player) {
            return res.status(404).json({ message: 'Player not found' });
        }

        res.json(player);
    } catch (err) {
        console.error('Error fetching player:', err);
        res.status(500).json({ message: 'Failed to fetch player' });
    }
});

module.exports = router;