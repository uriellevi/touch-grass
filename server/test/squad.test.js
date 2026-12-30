// בדיקות לקנייה ושחרור. רצות על מסד זמני נפרד שנמחק בסוף, ולא נוגעות ב-MONGO_URI.
// צריך MongoDB מקומי דלוק.
process.env.JWT_SECRET = 'test-secret';
const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { User, Team, Player, Game } = require('../models');

const DB_URI = `mongodb://127.0.0.1:27017/touch-grass-test-${process.pid}`;
let server, base, coachA, coachB, playerUser;

before(async () => {
    await mongoose.connect(DB_URI, { serverSelectionTimeoutMS: 5000 });
    const app = express();
    app.use(express.json());
    app.use('/api/squad', require('../routes/squad'));
    await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
    base = `http://127.0.0.1:${server.address().port}/api/squad`;
});

after(async () => {
    if (server) await new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); });
    if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
});

const addPlayers = (count, position, overall, teamId = null) => Player.insertMany(
    Array.from({ length: count }, (_, i) => ({
        name: `${position} ${i}`, position, overall, teamId,
        abilities: { speed: 50, passing: 50, accuracy: 50, defense: 50, goalkeeping: 50, stamina: 50, aggression: 50 },
    }))
);

async function addCoach(name, budget) {
    const team = await Team.create({ name, budget });
    const user = await User.create({ name, username: name, passwordHash: 'x', role: 'coach', teamId: team._id });
    return { team, token: jwt.sign({ userId: user._id }, process.env.JWT_SECRET) };
}

async function setSquad(coach, players) {
    const ids = players.map((p) => p._id);
    await Player.updateMany({ _id: { $in: ids } }, { teamId: coach.team._id });
    await Team.updateOne({ _id: coach.team._id }, { playerIds: ids });
}

beforeEach(async () => {
    await Promise.all([User, Team, Player, Game].map((M) => M.deleteMany({})));
    coachA = await addCoach('a', 600);
    coachB = await addCoach('b', 600);
    const user = await User.create({ name: 'p', username: 'p', passwordHash: 'x', role: 'player' });
    playerUser = { token: jwt.sign({ userId: user._id }, process.env.JWT_SECRET) };
});

async function call(coach, method = 'GET', path = '', body) {
    const res = await fetch(base + path, {
        method,
        headers: { 'Content-Type': 'application/json', ...(coach && { Authorization: `Bearer ${coach.token}` }) },
        body: body && JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
}
const buy = (coach, player) => call(coach, 'POST', '/players', { playerId: String(player._id) });
const release = (coach, player) => call(coach, 'DELETE', `/players/${player._id}`);
const assertRejected = (res, code, status = 409) => assert.deepEqual([res.status, res.body.code], [status, code]);

test('only a coach can use the squad routes', async () => {
    assert.equal((await call(null)).status, 401);
    assert.equal((await call(playerUser)).status, 403);
});

test('buy and release update player, team and remaining budget', async () => {
    await addPlayers(3, 'GK', 50);
    const [p] = await addPlayers(10, 'DEF', 60);

    const bought = await buy(coachA, p);
    assert.equal(bought.status, 201);
    assert.equal(bought.body.remainingBudget, 540);
    assert.equal(bought.body.players.length, 1);
    assert.equal(String((await Player.findById(p._id)).teamId), String(coachA.team._id));
    assert.deepEqual((await Team.findById(coachA.team._id)).playerIds.map(String), [String(p._id)]);

    const released = await release(coachA, p);
    assert.equal(released.status, 200);
    assert.equal(released.body.remainingBudget, 600);
    assert.equal((await Player.findById(p._id)).teamId, null);
    assert.equal((await Team.findById(coachA.team._id)).playerIds.length, 0);
});

test('a full squad of 9 can be bought, and a tenth player is rejected', async () => {
    const gks = await addPlayers(2, 'GK', 50);
    const outfield = await addPlayers(8, 'MID', 50);
    for (const p of [...outfield.slice(0, 7), ...gks]) assert.equal((await buy(coachA, p)).status, 201);
    assertRejected(await buy(coachA, outfield[7]), 'SQUAD_FULL');
});

test('goalkeeper rules', async () => {
    const gks = await addPlayers(4, 'GK', 50);
    const outfield = await addPlayers(10, 'DEF', 50);
    await setSquad(coachA, gks.slice(0, 2));
    assertRejected(await buy(coachA, gks[2]), 'GK_LIMIT');
    await setSquad(coachB, outfield.slice(0, 7));
    assertRejected(await buy(coachB, outfield[7]), 'GK_SLOTS_NEEDED');
});

test('budget rules', async () => {
    await addPlayers(3, 'GK', 60);
    await addPlayers(10, 'DEF', 60);
    const [star] = await addPlayers(1, 'FWD', 100);
    // בדיוק מספיק: 100 + 8 * 60 = 580. עם תקציב 579 כבר אי אפשר להשלים סגל
    await Team.updateOne({ _id: coachA.team._id }, { budget: 579 });
    assertRejected(await buy(coachA, star), 'CANNOT_COMPLETE_SQUAD');
    await Team.updateOne({ _id: coachA.team._id }, { budget: 99 });
    assertRejected(await buy(coachA, star), 'NOT_ENOUGH_BUDGET');
    await Team.updateOne({ _id: coachA.team._id }, { budget: 580 });
    assert.equal((await buy(coachA, star)).status, 201);
});

test('two coaches buying the same player: only one succeeds', async () => {
    await addPlayers(4, 'GK', 50);
    const [p] = await addPlayers(20, 'DEF', 50);
    const results = await Promise.all([buy(coachA, p), buy(coachB, p)]);
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
    assertRejected(results.find((r) => r.status === 409), 'PLAYER_TAKEN');
});

test('parallel purchases by one coach cannot exceed the squad rules', async () => {
    const gks = await addPlayers(2, 'GK', 50);
    const outfield = await addPlayers(10, 'DEF', 50);
    await setSquad(coachA, [...gks, ...outfield.slice(0, 6)]);
    const results = await Promise.all([buy(coachA, outfield[6]), buy(coachA, outfield[7])]);
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
    assert.equal(await Player.countDocuments({ teamId: coachA.team._id }), 9);
});

test("a coach cannot release another team's player", async () => {
    const [p] = await addPlayers(1, 'DEF', 50);
    await setSquad(coachB, [p]);
    assertRejected(await release(coachA, p), 'PLAYER_NOT_IN_SQUAD', 404);
    assert.equal(String((await Player.findById(p._id)).teamId), String(coachB.team._id));
});

test('squads are locked once the season has started', async () => {
    const [mine, free] = await addPlayers(2, 'DEF', 50);
    await setSquad(coachA, [mine]);
    await Game.create({
        homeTeam: coachA.team._id, awayTeam: coachB.team._id, round: 1,
        date: new Date(), refereeId: new mongoose.Types.ObjectId(),
    });
    assertRejected(await buy(coachA, free), 'SEASON_STARTED');
    assertRejected(await release(coachA, mine), 'SEASON_STARTED');
    assert.equal((await call(coachA)).body.seasonStarted, true);
});

test('bad ids', async () => {
    assertRejected(await call(coachA, 'POST', '/players', {}), 'INVALID_PLAYER_ID', 400);
    assertRejected(await buy(coachA, { _id: new mongoose.Types.ObjectId() }), 'PLAYER_NOT_FOUND', 404);
});
