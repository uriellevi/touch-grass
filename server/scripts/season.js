// סקריפט העונה. מגריל את לוח המשחקים בלבד, ולא מריץ משחקים.
// את המשחקים מריץ השרת (index.js), כל משחק כשמגיע התאריך שלו.
//
//   node scripts/season.js start [--date=2027-03-10] [--fill]
//       מגריל את 12 משחקי העונה ונועל קניות ושחרורים.
//       --date  יום המחזור הראשון (ברירת מחדל: מחר). כל מחזור שבוע אחרי הקודם.
//       --fill  משלים סגלים חסרים משחקנים פנויים (לבדיקות). עלול לחרוג מהתקציב.
//
//   node scripts/season.js reset
//       מוחק משחקים, סטטיסטיקות ופציעות (לבדיקות). שחקנים וקבוצות נשארים.

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const { startSeason, resetSeason } = require('../services/season');

const [command, ...rest] = process.argv.slice(2);
const flags = Object.fromEntries(
    rest.map((arg) => {
        const [key, value] = arg.replace(/^--/, '').split('=');
        return [key, value ?? true];
    })
);

function tomorrow() {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d;
}

async function main() {
    await mongoose.connect(process.env.MONGO_URI);

    if (command === 'start') {
        const startDate = flags.date ? new Date(flags.date) : tomorrow();
        if (Number.isNaN(startDate.getTime())) throw new Error('Invalid --date');
        const games = await startSeason({ startDate, fill: Boolean(flags.fill) });
        console.log(`Season started: ${games.length} games created, first round on ${startDate.toDateString()}`);
    } else if (command === 'reset') {
        await resetSeason();
        console.log('Season reset: games, stats and injuries cleared');
    } else {
        console.log('Usage: node scripts/season.js <start|reset> [flags]');
        process.exitCode = 1;
    }
}

main()
    .catch((err) => {
        console.error(err.message);
        process.exitCode = 1;
    })
    .finally(() => mongoose.connection.close());
