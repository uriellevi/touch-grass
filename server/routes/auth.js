const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User, Team, Player } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { generateAbilities } = require('../utils/playerGenerator');
const { POSITIONS, JWT_EXPIRES_IN } = require('../config');

const router = express.Router();

function createToken(user) {
    return jwt.sign({ userId: user._id, role: user.role }, process.env.JWT_SECRET, {
        expiresIn: JWT_EXPIRES_IN,
    });
}

// מה שהלקוח מקבל על המשתמש (בלי הסיסמה)
function publicUser(user) {
    return {
        _id: user._id,
        name: user.name,
        username: user.username,
        role: user.role,
        teamId: user.teamId,
        playerId: user.playerId,
    };
}

// POST /api/auth/register
// גוף: { name, username, password, role: 'player' | 'coach', position (רק לשחקן) }
router.post('/register', async (req, res) => {
    const { name, username, password, role, position } = req.body || {};

    if (!name?.trim() || !username?.trim() || !password || !role) {
        return res.status(400).json({ message: 'Missing required fields' });
    }
    if (!['player', 'coach'].includes(role)) {
        return res.status(400).json({ message: 'Role must be player or coach' });
    }
    if (role === 'player' && !POSITIONS.includes(position)) {
        return res.status(400).json({ message: 'Position must be GK, DEF, MID or FWD' });
    }

    const normalizedUsername = username.trim().toLowerCase();
    if (await User.exists({ username: normalizedUsername })) {
        return res.status(409).json({ message: 'Username already taken' });
    }

    const userId = new mongoose.Types.ObjectId();
    const passwordHash = await bcrypt.hash(password, 10);
    let createdPlayerId = null;
    let assignedTeamId = null;

    try {
        if (role === 'player') {
            // שחקן חדש נכנס למאגר הפנויים עם יכולות מוגרלות
            const { abilities, overall } = generateAbilities(position);
            const player = await Player.create({ name: name.trim(), position, abilities, overall });
            createdPlayerId = player._id;
        } else {
            // מאמן מקבל קבוצה אקראית שאין לה מאמן.
            // העדכון מותנה ב-coachId: null, כך ששני מאמנים לא יקבלו את אותה קבוצה
            const freeTeams = await Team.find({ coachId: null }).select('_id');
            const shuffled = freeTeams.sort(() => Math.random() - 0.5);
            for (const t of shuffled) {
                const team = await Team.findOneAndUpdate(
                    { _id: t._id, coachId: null },
                    { coachId: userId },
                    { returnDocument: 'after' }
                );
                if (team) {
                    assignedTeamId = team._id;
                    break;
                }
            }
            if (!assignedTeamId) {
                return res.status(409).json({ message: 'All teams already have a coach' });
            }
        }

        const user = await User.create({
            _id: userId,
            name: name.trim(),
            username: normalizedUsername,
            passwordHash,
            role,
            teamId: assignedTeamId,
            playerId: createdPlayerId,
        });

        res.status(201).json({ token: createToken(user), user: publicUser(user) });
    } catch (err) {
        // ביטול מה שכבר נוצר, כדי לא להשאיר שחקן או קבוצה תפוסה בלי משתמש
        if (createdPlayerId) await Player.deleteOne({ _id: createdPlayerId });
        if (assignedTeamId) await Team.updateOne({ _id: assignedTeamId, coachId: userId }, { coachId: null });

        if (err.code === 11000) {
            return res.status(409).json({ message: 'Username already taken' });
        }
        console.error('Error registering user:', err);
        res.status(500).json({ message: 'Failed to register' });
    }
});

// POST /api/auth/login
// גוף: { username, password }
router.post('/login', async (req, res) => {
    try {
        const { username, password } = req.body || {};
        const user = username && password
            ? await User.findOne({ username: String(username).trim().toLowerCase() })
            : null;

        // הודעה אחת לכל המקרים, בלי לומר אם שם המשתמש או הסיסמה שגויים
        if (!user || !(await bcrypt.compare(String(password), user.passwordHash))) {
            return res.status(401).json({ message: 'Invalid username or password' });
        }

        res.json({ token: createToken(user), user: publicUser(user) });
    } catch (err) {
        console.error('Error logging in:', err);
        res.status(500).json({ message: 'Failed to log in' });
    }
});

// GET /api/auth/me — המשתמש המחובר, לפי הטוקן
router.get('/me', requireAuth, (req, res) => {
    res.json(publicUser(req.user));
});

module.exports = router;
