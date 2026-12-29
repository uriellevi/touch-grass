// בדיקה ובנייה של הרכבים. משמש גם את נתיב שמירת ההרכב וגם את הרצת המשחק.
const { STARTERS, BENCH_SIZE } = require('../config');

const idStr = (id) => String(id);
const isFit = (p) => (p.injuredGames || 0) === 0;
const byOverall = (a, b) => b.overall - a.overall;

// מחזיר הודעת שגיאה, או null אם ההרכב תקין.
// teamPlayers: מסמכי השחקנים של הקבוצה. starters / bench: מערכי מזהים.
function validateLineup(teamPlayers, starters, bench) {
    if (!Array.isArray(starters) || !Array.isArray(bench)) {
        return 'starters and bench must be arrays';
    }
    if (starters.length !== STARTERS) {
        return `Lineup must have exactly ${STARTERS} starters`;
    }
    if (bench.length > BENCH_SIZE) {
        return `Bench can have at most ${BENCH_SIZE} players`;
    }

    const all = [...starters, ...bench].map(idStr);
    if (new Set(all).size !== all.length) {
        return 'A player appears more than once';
    }

    const byId = new Map(teamPlayers.map((p) => [idStr(p._id), p]));
    for (const id of all) {
        const player = byId.get(id);
        if (!player) return 'Player is not in your team';
        if (!isFit(player)) return `${player.name} is injured`;
    }

    const goalkeepers = starters.filter((id) => byId.get(idStr(id)).position === 'GK');
    if (goalkeepers.length !== 1) {
        return 'Lineup must have exactly one goalkeeper';
    }

    return null;
}

// בונה הרכב תקין ככל האפשר מתוך הצעה (הרכב שמור, הרכב קודם, או כלום).
// שחקנים פצועים או שכבר לא בקבוצה יוצאים, והחוסרים מושלמים לפי רמה כללית.
function buildLineup(teamPlayers, candidate = {}) {
    const fit = teamPlayers.filter(isFit);
    const byId = new Map(fit.map((p) => [idStr(p._id), p]));
    const used = new Set();
    const take = (p) => { used.add(idStr(p._id)); return p; };
    const pick = (ids) => (ids || []).map(idStr).filter((id) => byId.has(id) && !used.has(id)).map((id) => byId.get(id));

    // שוער: מההרכב המוצע, אחרת מהספסל המוצע, אחרת השוער הכשיר הטוב ביותר
    const proposedStarters = pick(candidate.starters);
    const proposedBench = pick(candidate.bench);
    const gk =
        proposedStarters.find((p) => p.position === 'GK') ||
        proposedBench.find((p) => p.position === 'GK') ||
        fit.filter((p) => p.position === 'GK').sort(byOverall)[0] ||
        null;

    const starters = [];
    if (gk) starters.push(take(gk));

    // שחקני שדה: מההרכב המוצע, אחר כך מהספסל המוצע לפי הסדר, ואז הטובים ביותר שנשארו
    const outfieldPool = [
        ...proposedStarters,
        ...proposedBench,
        ...fit.slice().sort(byOverall),
    ].filter((p) => p.position !== 'GK' || !gk);

    for (const p of outfieldPool) {
        if (starters.length >= STARTERS) break;
        if (!used.has(idStr(p._id))) starters.push(take(p));
    }

    // ספסל: לפי הסדר המוצע, ואז הטובים ביותר שנשארו
    const bench = [];
    for (const p of [...proposedBench, ...fit.slice().sort(byOverall)]) {
        if (bench.length >= BENCH_SIZE) break;
        if (!used.has(idStr(p._id))) bench.push(take(p));
    }

    return { starters, bench };
}

module.exports = { validateLineup, buildLineup };
