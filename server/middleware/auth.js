const jwt = require('jsonwebtoken');
const { User } = require('../models');

// בודק את הטוקן בכותרת Authorization: Bearer <token> ושם את המשתמש ב-req.user
async function requireAuth(req, res, next) {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');

    if (scheme !== 'Bearer' || !token) {
        return res.status(401).json({ message: 'Not logged in' });
    }

    try {
        const payload = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findById(payload.userId).select('-passwordHash');
        if (!user) {
            return res.status(401).json({ message: 'Not logged in' });
        }
        req.user = user;
        next();
    } catch {
        return res.status(401).json({ message: 'Not logged in' });
    }
}

// מאפשר גישה רק לתפקיד מסוים. משתמשים אחרי requireAuth
function requireRole(role) {
    return (req, res, next) => {
        if (req.user.role !== role) {
            return res.status(403).json({ message: 'Forbidden' });
        }
        next();
    };
}

module.exports = { requireAuth, requireRole };
