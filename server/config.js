// מספרים קבועים של הליגה. כל הקוד בשרת קורא אותם מכאן, כדי שאפשר יהיה לשנות במקום אחד.
module.exports = {
    SQUAD_SIZE: 9,             // שחקנים בסגל
    GK_IN_SQUAD: 2,            // שוערים בסגל
    STARTERS: 6,               // שוער ועוד 5
    BENCH_SIZE: 3,             // שחקנים בספסל
    ROUNDS: 6,                 // מחזורים בעונה
    DAYS_BETWEEN_ROUNDS: 7,    // ימים בין מחזור למחזור
    POSITIONS: ['GK', 'DEF', 'MID', 'FWD'],
    TACTICS: ['attacking', 'balanced', 'defensive'],
    DEFAULT_TACTIC: 'balanced',
    INJURY_GAMES: { min: 1, max: 3 }, // לכמה משחקים שחקן נפצע
    JWT_EXPIRES_IN: '7d',
};
