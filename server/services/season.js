// פתיחת עונה: בדיקת סגלים, יצירת לוח משחקים, ונעילת קניות ושחרורים.
const { Game, Team, Player, Referee, PlayerStat } = require('../models');
const { SQUAD_SIZE, GK_IN_SQUAD, ROUNDS, DAYS_BETWEEN_ROUNDS } = require('../config');

// העונה התחילה אם יש משחקים במסד. נתיבי קנייה ושחרור צריכים לבדוק את זה.
async function isSeasonStarted() {
    return Boolean(await Game.exists({}));
}

const shuffle = (arr) => arr.slice().sort(() => Math.random() - 0.5);

// שיטת הסבב: קבוצה אחת קבועה והשאר מסתובבות. מחזיר מחזורים של זוגות [בית, חוץ].
// חצי העונה השני הוא אותם משחקים עם בית וחוץ הפוכים.
function roundRobin(teamIds) {
    const teams = shuffle(teamIds);
    const n = teams.length;
    const firstHalf = [];

    for (let r = 0; r < n - 1; r++) {
        const round = [];
        for (let i = 0; i < n / 2; i++) {
            const a = teams[i];
            const b = teams[n - 1 - i];
            round.push(r % 2 === 0 ? [a, b] : [b, a]);
        }
        firstHalf.push(round);
        teams.splice(1, 0, teams.pop()); // סיבוב כל הקבוצות חוץ מהראשונה
    }

    const secondHalf = firstHalf.map((round) => round.map(([h, a]) => [a, h]));
    return [...firstHalf, ...secondHalf];
}

// משלים סגלים חסרים משחקנים פנויים, לבדיקות בלבד.
// מעדיף שחקנים שמתאימים לתקציב, אבל אם אין כאלה לוקח את הזול ביותר גם במחיר של חריגה.
async function fillSquads(log) {
    const teams = await Team.find();
    for (const team of teams) {
        const squad = await Player.find({ teamId: team._id });
        let remaining = team.budget - squad.reduce((sum, p) => sum + p.overall, 0);
        let gkNeeded = Math.max(0, GK_IN_SQUAD - squad.filter((p) => p.position === 'GK').length);
        let slots = SQUAD_SIZE - squad.length;

        while (slots > 0) {
            const needGK = gkNeeded > 0;
            const free = await Player.find({ teamId: null }).sort({ overall: 1 });
            const cheapest = free.length ? free[0].overall : 0;
            const reserve = (slots - 1) * cheapest; // משאיר כסף לשאר המקומות
            const options = free.filter(
                (p) => (needGK ? p.position === 'GK' : p.position !== 'GK') && p.overall <= remaining - reserve
            );
            const choice = options.length ? options[Math.floor(Math.random() * options.length)] : free.find((p) => (needGK ? p.position === 'GK' : p.position !== 'GK'));
            if (!choice) throw new Error(`Not enough free players to fill ${team.name}`);

            await Player.updateOne({ _id: choice._id }, { teamId: team._id });
            await Team.updateOne({ _id: team._id }, { $addToSet: { playerIds: choice._id } });
            remaining -= choice.overall;
            slots--;
            if (needGK) gkNeeded--;
        }
        log(`Filled ${team.name}: ${SQUAD_SIZE} players, budget left ${remaining}`);
    }
}

// מחזיר רשימת בעיות בסגלים (ריקה אם הכול תקין)
async function checkSquads() {
    const teams = await Team.find();
    const problems = [];
    for (const team of teams) {
        const squad = await Player.find({ teamId: team._id });
        const gks = squad.filter((p) => p.position === 'GK').length;
        if (squad.length !== SQUAD_SIZE || gks !== GK_IN_SQUAD) {
            problems.push(`${team.name}: ${squad.length}/${SQUAD_SIZE} players, ${gks}/${GK_IN_SQUAD} goalkeepers`);
        }
    }
    return problems;
}

// יוצר את משחקי העונה. startDate הוא היום של המחזור הראשון.
async function startSeason({ startDate, fill = false, log = console.log } = {}) {
    if (await isSeasonStarted()) {
        throw new Error('The season has already started (there are games in the database)');
    }

    if (fill) await fillSquads(log);
    const problems = await checkSquads();
    if (problems.length > 0) {
        throw new Error(`Squads are not complete:\n  ${problems.join('\n  ')}`);
    }

    const teams = await Team.find().select('_id');
    const referees = await Referee.find().select('_id');
    if (teams.length < 2 || teams.length % 2 !== 0) throw new Error('Need an even number of teams');
    if (referees.length === 0) throw new Error('No referees in the database');

    const rounds = roundRobin(teams.map((t) => t._id));
    if (rounds.length !== ROUNDS) {
        throw new Error(`Schedule has ${rounds.length} rounds, expected ${ROUNDS}`);
    }

    const first = new Date(startDate);
    const games = [];
    rounds.forEach((round, r) => {
        const refs = shuffle(referees); // שופט שונה לכל משחק באותו מחזור, אם יש מספיק
        round.forEach(([homeTeam, awayTeam], i) => {
            const date = new Date(first);
            date.setDate(first.getDate() + r * DAYS_BETWEEN_ROUNDS);
            date.setHours(18 + i, 0, 0, 0); // משחקי המחזור אחד אחרי השני: 18:00, 19:00
            games.push({
                homeTeam,
                awayTeam,
                round: r + 1,
                date,
                refereeId: refs[i % refs.length]._id,
            });
        });
    });

    return Game.insertMany(games);
}

// מוחק את העונה: משחקים, סטטיסטיקות ופציעות. לבדיקות בלבד.
async function resetSeason() {
    await Promise.all([
        Game.deleteMany({}),
        PlayerStat.deleteMany({}),
        Player.updateMany({}, { injuredGames: 0 }),
    ]);
}

module.exports = { isSeasonStarted, startSeason, resetSeason, roundRobin };
