const express = require('express');
const mongoose = require('mongoose');
const { Team } = require('../models');

const router = express.Router();

// GET /api/teams — שליפת כל הקבוצות
router.get('/', async (req, res) => {
    try {
        const teams = await Team.find().sort({ budget: -1 });
        res.json(teams);
    } catch (err) {
        console.error('Error fetching teams:', err);
        res.status(500).json({ message: 'Failed to fetch teams' });
    }
});

// GET /api/teams/:id — שליפת קבוצה ספציפית לפי ID
router.get('/:id', async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({ message: 'Invalid team ID format' });
        }

        const team = await Team.findById(id).populate('playerIds');

        if (!team) {
            return res.status(404).json({ message: 'Team not found' });
        }

        res.json(team);
    } catch (err) {
        console.error('Error fetching team:', err);
        res.status(500).json({ message: 'Failed to fetch team' });
    }
});

module.exports = router;