// ==========================================
// 1. Engine Configuration & Tuning Constants
// ==========================================
const MATCH_DURATION = 40;               // Match length in minutes
const ON_PITCH_OUTFIELD_COUNT = 5;       // 5 outfield + 1 GK = 6 players
const MAX_SUBS_PER_TEAM = 3;

const CHANCE_PROB_PER_MINUTE = 0.30;     // Base chance of a scoring opportunity per minute
const BASE_GOAL_PROB = 0.36;             // Base probability a chance becomes a goal

const ASSIST_PROB = 0.70;                // Chance that a goal has an assist

const HOME_ADVANTAGE_MULTIPLIER = 1.06;  // +6% boost to home team ratings

const BASE_CARD_PROB_PER_MINUTE = 0.055; // Scaled by referee strictness & player aggression
const STRAIGHT_RED_PROB = 0.06;          // Chance that a card is a straight red (at strictness 5)

const BASE_INJURY_PROB_PER_MINUTE = 0.0075;
const FATIGUE_SUB_MINUTE = 20;           // Earliest minute for automatic fatigue subs
const FATIGUE_SUB_THRESHOLD = 55;        // Stamina level that triggers an auto-sub

const TACTICS = {
    attacking: { creation: 1.15, finishing: 1.08, defense: 0.85, staminaDrain: 1.25 },
    balanced: { creation: 1.00, finishing: 1.00, defense: 1.00, staminaDrain: 1.00 },
    defensive: { creation: 0.85, finishing: 0.92, defense: 1.15, staminaDrain: 0.85 },
};

const TACTIC_NAMES = Object.keys(TACTICS);

// ==========================================
// 2. Sample Teams (6 starters + 3 bench each) & Referee
// ==========================================
const strongTeam = {
    name: "Haifa Sharks",
    players: [
        // Starters (first 6)
        { name: "Avi Cohen", position: "GK", abilities: { speed: 50, passing: 60, accuracy: 40, defense: 75, goalkeeping: 86, stamina: 75, aggression: 50 } },
        { name: "Dan Levi", position: "DEF", abilities: { speed: 78, passing: 74, accuracy: 55, defense: 85, goalkeeping: 15, stamina: 82, aggression: 75 } },
        { name: "Omer Tal", position: "DEF", abilities: { speed: 76, passing: 72, accuracy: 58, defense: 84, goalkeeping: 15, stamina: 80, aggression: 70 } },
        { name: "Noam Bar", position: "MID", abilities: { speed: 84, passing: 88, accuracy: 78, defense: 70, goalkeeping: 10, stamina: 85, aggression: 60 } },
        { name: "Itay Mizrahi", position: "MID", abilities: { speed: 85, passing: 86, accuracy: 80, defense: 68, goalkeeping: 10, stamina: 84, aggression: 55 } },
        { name: "Yael Katz", position: "FWD", abilities: { speed: 88, passing: 80, accuracy: 89, defense: 45, goalkeeping: 10, stamina: 80, aggression: 65 } },
        // Bench
        { name: "Doron Shapira", position: "GK", abilities: { speed: 48, passing: 55, accuracy: 35, defense: 65, goalkeeping: 76, stamina: 72, aggression: 45 } },
        { name: "Eran Gold", position: "DEF", abilities: { speed: 74, passing: 70, accuracy: 50, defense: 80, goalkeeping: 10, stamina: 78, aggression: 68 } },
        { name: "Maya Weiss", position: "FWD", abilities: { speed: 83, passing: 76, accuracy: 82, defense: 42, goalkeeping: 10, stamina: 79, aggression: 58 } },
    ],
};

const weakTeam = {
    name: "Carmel Underdogs",
    players: [
        // Starters (first 6)
        { name: "Roi Peretz", position: "GK", abilities: { speed: 45, passing: 50, accuracy: 35, defense: 50, goalkeeping: 58, stamina: 65, aggression: 45 } },
        { name: "Tom Azulay", position: "DEF", abilities: { speed: 55, passing: 52, accuracy: 40, defense: 58, goalkeeping: 10, stamina: 65, aggression: 65 } },
        { name: "Gal Friedman", position: "DEF", abilities: { speed: 54, passing: 55, accuracy: 42, defense: 56, goalkeeping: 10, stamina: 64, aggression: 62 } },
        { name: "Lior Dayan", position: "MID", abilities: { speed: 58, passing: 60, accuracy: 52, defense: 50, goalkeeping: 10, stamina: 66, aggression: 55 } },
        { name: "Shai Ben-David", position: "MID", abilities: { speed: 60, passing: 58, accuracy: 54, defense: 48, goalkeeping: 10, stamina: 65, aggression: 58 } },
        { name: "Amit Shalom", position: "FWD", abilities: { speed: 62, passing: 55, accuracy: 60, defense: 35, goalkeeping: 10, stamina: 62, aggression: 60 } },
        // Bench
        { name: "Nadav Malka", position: "GK", abilities: { speed: 42, passing: 45, accuracy: 30, defense: 45, goalkeeping: 52, stamina: 60, aggression: 40 } },
        { name: "Yoni Biton", position: "DEF", abilities: { speed: 52, passing: 50, accuracy: 38, defense: 54, goalkeeping: 10, stamina: 62, aggression: 60 } },
        { name: "Eden Avraham", position: "MID", abilities: { speed: 57, passing: 56, accuracy: 50, defense: 46, goalkeeping: 10, stamina: 64, aggression: 52 } },
    ],
};

const defaultReferee = {
    name: "Eliyahu Ref",
    strictness: 5, // 1 (lenient) to 10 (very strict)
};

// ==========================================
// 3. Helper Functions
// ==========================================
function average(numbers) {
    if (numbers.length === 0) return 0;
    return numbers.reduce((sum, n) => sum + n, 0) / numbers.length;
}

function pickRandom(items) {
    return items[Math.floor(Math.random() * items.length)];
}

function pickWeighted(items, weightFn) {
    if (items.length === 0) return null;
    const weights = items.map((item) => Math.max(0, weightFn(item)));
    const total = weights.reduce((sum, w) => sum + w, 0);

    if (total <= 0) return pickRandom(items);

    let roll = Math.random() * total;
    for (let i = 0; i < items.length; i++) {
        roll -= weights[i];
        if (roll <= 0) return items[i];
    }
    return items[items.length - 1];
}

// Stamina >= 70 gives full 1.0 performance; drops linearly down to 0.65 at 0 stamina
function getFatigueFactor(currentStamina) {
    if (currentStamina >= 70) return 1.0;
    return 0.65 + (Math.max(0, currentStamina) / 70) * 0.35;
}

// Create mutable match state for a team without modifying original objects
function createTeamState(team, isHome, tactic) {
    // Mongoose documents must become plain objects before they can be copied with "..."
    const plainPlayers = team.players.map((p) => (typeof p.toObject === "function" ? p.toObject() : p));

    const clonedPlayers = plainPlayers.map((p) => ({
        ...p,
        abilities: { ...p.abilities },
        currentStamina: 100,
        yellowCards: 0,
        redCard: false,
        injured: false,
        isPlayingGK: false,
    }));

    // Pick 1 GK + 5 outfield players for starting lineup if available
    const starterGKIndex = clonedPlayers.findIndex((p) => p.position === "GK");
    const starters = [];
    const bench = [];

    if (starterGKIndex !== -1) {
        const gk = clonedPlayers[starterGKIndex];
        gk.isPlayingGK = true;
        starters.push(gk);
    }

    for (let i = 0; i < clonedPlayers.length; i++) {
        if (i === starterGKIndex) continue;
        if (starters.length < 6) {
            starters.push(clonedPlayers[i]);
        } else {
            bench.push(clonedPlayers[i]);
        }
    }

    // Fallback if team has no designated GK
    if (!starters.some((p) => p.isPlayingGK) && starters.length > 0) {
        starters[0].isPlayingGK = true;
    }

    return {
        id: team._id || null, // null for the sample teams, which are not in the database
        name: team.name,
        isHome,
        tactic,
        onPitch: starters,
        bench,
        score: 0,
        subsUsed: 0,
        stats: {
            chances: 0,
            yellowCards: 0,
            redCards: 0,
            injuries: 0,
            substitutions: 0,
        },
    };
}

// ==========================================
// 4. Dynamic Ratings, Stamina, Subs, Cards & Injuries
// ==========================================
function calculateTeamRatings(teamState) {
    const outfield = teamState.onPitch.filter((p) => !p.isPlayingGK);
    const goalkeeper = teamState.onPitch.find((p) => p.isPlayingGK);

    const tacticMod = TACTICS[teamState.tactic];
    const homeMod = teamState.isHome ? HOME_ADVANTAGE_MULTIPLIER : 1.0;

    // Being down a player (red card / unreplaced injury) reduces creation & defense
    const manpowerMod = Math.min(outfield.length / ON_PITCH_OUTFIELD_COUNT, 1.0);

    const goalkeeping = goalkeeper
        ? Math.max(goalkeeper.abilities.goalkeeping, 25) * getFatigueFactor(goalkeeper.currentStamina)
        : 20;

    if (outfield.length === 0) {
        return { creation: 1, finishing: 1, defense: 1, goalkeeping };
    }

    const rawCreation = average(
        outfield.map((p) => ((p.abilities.speed + p.abilities.passing) / 2) * getFatigueFactor(p.currentStamina))
    );
    const rawFinishing = average(
        outfield.map((p) => p.abilities.accuracy * getFatigueFactor(p.currentStamina))
    );
    const rawDefense = average(
        outfield.map((p) => p.abilities.defense * getFatigueFactor(p.currentStamina))
    );

    return {
        creation: rawCreation * tacticMod.creation * homeMod * manpowerMod,
        finishing: rawFinishing * tacticMod.finishing * homeMod,
        defense: rawDefense * tacticMod.defense * homeMod * manpowerMod,
        goalkeeping,
    };
}

function drainTeamStamina(teamState) {
    const tacticDrain = TACTICS[teamState.tactic].staminaDrain;

    for (const player of teamState.onPitch) {
        // Higher stamina stat means slower fatigue drain
        const baseDrain = 2.0 - (player.abilities.stamina / 100) * 1.1;
        const roleFactor = player.isPlayingGK ? 0.35 : 1.0;
        player.currentStamina = Math.max(0, player.currentStamina - baseDrain * tacticDrain * roleFactor);
    }
}

function findBestBenchPlayer(bench, preferredPosition, needGK = false) {
    if (bench.length === 0) return null;

    if (needGK) {
        const gk = bench.find((p) => p.position === "GK");
        if (gk) return gk;
    }

    // Prefer exact position match
    const exactMatch = bench.find((p) => p.position === preferredPosition);
    if (exactMatch) return exactMatch;

    // Otherwise prefer any outfield player if we don't need a GK
    if (!needGK) {
        const outfieldSub = bench.find((p) => p.position !== "GK");
        if (outfieldSub) return outfieldSub;
    }

    return bench[0];
}

function performSubstitution(teamState, playerOut, reason, minute, events, scoreStr, forceGKRole = false) {
    if (teamState.subsUsed >= MAX_SUBS_PER_TEAM || teamState.bench.length === 0) {
        return null;
    }

    const needGK = forceGKRole || playerOut.isPlayingGK;
    const playerIn = findBestBenchPlayer(teamState.bench, playerOut.position, needGK);
    if (!playerIn) return null;

    // Remove incoming player from bench
    teamState.bench = teamState.bench.filter((p) => p !== playerIn);

    // Remove outgoing player from pitch (if still there)
    teamState.onPitch = teamState.onPitch.filter((p) => p !== playerOut);

    playerIn.isPlayingGK = needGK;
    teamState.onPitch.push(playerIn);

    teamState.subsUsed++;
    teamState.stats.substitutions++;

    events.push({
        minute,
        type: "substitution",
        teamId: teamState.id,
        team: teamState.name,
        playerId: playerOut._id || null,       // player going off
        relatedPlayerId: playerIn._id || null, // player coming on
        playerOut: playerOut.name,
        playerIn: playerIn.name,
        reason,
        score: scoreStr,
    });

    return playerIn;
}

// Ensure the team always has someone in goal if the GK is injured or sent off
function ensureGoalkeeper(teamState, minute, events, scoreStr, wasRedCard) {
    if (teamState.onPitch.some((p) => p.isPlayingGK)) return;

    // If GK was sent off, team must play down a player: sacrifice an outfield player for bench GK if possible
    if (wasRedCard) {
        const benchGK = teamState.bench.find((p) => p.position === "GK");
        const outfield = teamState.onPitch.filter((p) => !p.isPlayingGK);

        if (benchGK && teamState.subsUsed < MAX_SUBS_PER_TEAM && outfield.length > 0) {
            const sacrificed = outfield.sort((a, b) => a.currentStamina - b.currentStamina)[0];
            performSubstitution(teamState, sacrificed, "gk_red_card", minute, events, scoreStr, true);
            return;
        }
    }

    // Fallback: assign an active outfield player as makeshift goalkeeper
    if (teamState.onPitch.length > 0) {
        const makeshiftGK = teamState.onPitch[0];
        makeshiftGK.isPlayingGK = true;
    }
}

function handleCardCheck(homeState, awayState, referee, minute, events, scoreStr) {
    const allActive = [
        ...homeState.onPitch.map((player) => ({ player, teamState: homeState })),
        ...awayState.onPitch.map((player) => ({ player, teamState: awayState })),
    ];
    if (allActive.length === 0) return;

    const avgAggression = average(allActive.map((entry) => entry.player.abilities.aggression));
    const strictnessFactor = referee.strictness / 5;
    const cardProb = BASE_CARD_PROB_PER_MINUTE * strictnessFactor * (avgAggression / 60);

    if (Math.random() >= cardProb) return;

    const offender = pickWeighted(allActive, (entry) => entry.player.abilities.aggression);
    if (!offender) return;

    const { player, teamState } = offender;
    const isStraightRed = Math.random() < STRAIGHT_RED_PROB * strictnessFactor;

    if (isStraightRed) {
        player.redCard = true;
        teamState.stats.redCards++;
        teamState.onPitch = teamState.onPitch.filter((p) => p !== player);

        events.push({
            minute,
            type: "red_card",
            teamId: teamState.id,
            team: teamState.name,
            playerId: player._id || null,
            player: player.name,
            reason: "straight_red",
            score: scoreStr,
        });

        if (player.isPlayingGK) {
            ensureGoalkeeper(teamState, minute, events, scoreStr, true);
        }
        return;
    }

    // Yellow card
    player.yellowCards++;
    teamState.stats.yellowCards++;

    events.push({
        minute,
        type: "yellow_card",
        teamId: teamState.id,
        team: teamState.name,
        playerId: player._id || null,
        player: player.name,
        score: scoreStr,
    });

    // Second yellow -> red card ejection
    if (player.yellowCards >= 2) {
        player.redCard = true;
        teamState.stats.redCards++;
        teamState.onPitch = teamState.onPitch.filter((p) => p !== player);

        events.push({
            minute,
            type: "red_card",
            teamId: teamState.id,
            team: teamState.name,
            playerId: player._id || null,
            player: player.name,
            reason: "second_yellow",
            score: scoreStr,
        });

        if (player.isPlayingGK) {
            ensureGoalkeeper(teamState, minute, events, scoreStr, true);
        }
    }
}

function handleInjuryCheck(homeState, awayState, minute, events, scoreStr) {
    const allActive = [
        ...homeState.onPitch.map((player) => ({ player, teamState: homeState })),
        ...awayState.onPitch.map((player) => ({ player, teamState: awayState })),
    ];
    if (allActive.length === 0) return;

    if (Math.random() >= BASE_INJURY_PROB_PER_MINUTE) return;

    // Tired players are more likely to get injured
    const victim = pickWeighted(allActive, (entry) => 110 - entry.player.currentStamina);
    if (!victim) return;

    const { player, teamState } = victim;
    player.injured = true;
    teamState.stats.injuries++;
    teamState.onPitch = teamState.onPitch.filter((p) => p !== player);

    events.push({
        minute,
        type: "injury",
        teamId: teamState.id,
        team: teamState.name,
        playerId: player._id || null,
        player: player.name,
        score: scoreStr,
    });

    // Try automatic substitution for the injured player
    const sub = performSubstitution(teamState, player, "injury", minute, events, scoreStr, player.isPlayingGK);

    if (!sub && player.isPlayingGK) {
        ensureGoalkeeper(teamState, minute, events, scoreStr, false);
    }
}

function handleFatigueSubs(teamState, minute, events, scoreStr) {
    if (minute < FATIGUE_SUB_MINUTE) return;
    if (teamState.subsUsed >= MAX_SUBS_PER_TEAM) return;
    if (!teamState.bench.some((p) => p.position !== "GK")) return;

    const tiredOutfield = teamState.onPitch
        .filter((p) => !p.isPlayingGK && p.currentStamina < FATIGUE_SUB_THRESHOLD)
        .sort((a, b) => a.currentStamina - b.currentStamina);

    if (tiredOutfield.length > 0) {
        performSubstitution(teamState, tiredOutfield[0], "fatigue", minute, events, scoreStr, false);
    }
}

function pickScorer(teamState) {
    const outfield = teamState.onPitch.filter((p) => !p.isPlayingGK);
    const candidates = outfield.length > 0 ? outfield : teamState.onPitch;
    return pickWeighted(
        candidates,
        (p) => p.abilities.accuracy * getFatigueFactor(p.currentStamina)
    );
}

// Pick the teammate who assisted the goal, or null for a solo goal
function pickAssister(teamState, scorer) {
    if (Math.random() >= ASSIST_PROB) return null;

    const candidates = teamState.onPitch.filter((p) => !p.isPlayingGK && p !== scorer);
    return pickWeighted(
        candidates,
        (p) => p.abilities.passing * getFatigueFactor(p.currentStamina)
    );
}

// ==========================================
// 5. Core Match Simulation Engine
// ==========================================
function simulateMatch(teamA, teamB, options = {}) {
    const referee = options.referee || defaultReferee;

    // Randomly assign home advantage and tactics unless explicitly provided
    const isTeamAHome =
        typeof options.isTeamAHome === "boolean" ? options.isTeamAHome : Math.random() < 0.5;
    const tacticA = options.tacticA || pickRandom(TACTIC_NAMES);
    const tacticB = options.tacticB || pickRandom(TACTIC_NAMES);

    const stateA = createTeamState(teamA, isTeamAHome, tacticA);
    const stateB = createTeamState(teamB, !isTeamAHome, tacticB);

    const homeState = isTeamAHome ? stateA : stateB;
    const awayState = isTeamAHome ? stateB : stateA;

    const events = [];

    for (let minute = 1; minute <= MATCH_DURATION; minute++) {
        const scoreStr = () => `${stateA.score}-${stateB.score}`;

        // 1. Drain stamina for all active players
        drainTeamStamina(stateA);
        drainTeamStamina(stateB);

        // 2. Automatic fatigue substitutions
        handleFatigueSubs(stateA, minute, events, scoreStr());
        handleFatigueSubs(stateB, minute, events, scoreStr());

        // 3. Fouls, yellow cards & red card ejections
        handleCardCheck(homeState, awayState, referee, minute, events, scoreStr());

        // 4. Injuries & automatic injury substitutions
        handleInjuryCheck(homeState, awayState, minute, events, scoreStr());

        // 5. Scoring opportunity check
        if (Math.random() <= CHANCE_PROB_PER_MINUTE) {
            const ratingsA = calculateTeamRatings(stateA);
            const ratingsB = calculateTeamRatings(stateB);

            const attackPowerA = ratingsA.creation / (ratingsA.creation + ratingsB.defense);
            const attackPowerB = ratingsB.creation / (ratingsB.creation + ratingsA.defense);
            const teamAChanceShare = attackPowerA / (attackPowerA + attackPowerB);

            const isTeamAAttacking = Math.random() < teamAChanceShare;
            const attackingState = isTeamAAttacking ? stateA : stateB;
            const attackingRatings = isTeamAAttacking ? ratingsA : ratingsB;
            const defendingRatings = isTeamAAttacking ? ratingsB : ratingsA;

            attackingState.stats.chances++;

            const rawGoalProb = BASE_GOAL_PROB * (attackingRatings.finishing / defendingRatings.goalkeeping);
            const goalProb = Math.min(Math.max(rawGoalProb, 0.1), 0.8);

            if (Math.random() < goalProb) {
                attackingState.score++;
                const scorer = pickScorer(attackingState);
                const assister = pickAssister(attackingState, scorer);

                events.push({
                    minute,
                    type: "goal",
                    teamId: attackingState.id,
                    team: attackingState.name,
                    playerId: scorer._id || null,
                    relatedPlayerId: assister ? assister._id || null : null, // player who assisted
                    player: scorer.name,
                    assist: assister ? assister.name : null,
                    score: scoreStr(),
                });
            }
        }
    }

    return {
        teamA: stateA.name,
        teamB: stateB.name,
        homeTeam: homeState.name,
        awayTeam: awayState.name,
        tactics: {
            [stateA.name]: stateA.tactic,
            [stateB.name]: stateB.tactic,
        },
        referee: referee.name,
        scoreA: stateA.score,
        scoreB: stateB.score,
        stats: {
            teamA: stateA.stats,
            teamB: stateB.stats,
        },
        events,
    };
}

// ==========================================
// 6. Benchmark Suite (1,000 games) & Sample Log
// ==========================================
function runBenchmark(title, teamA, teamB, games = 1000, options = {}) {
    let winsA = 0;
    let winsB = 0;
    let draws = 0;
    let totalGoals = 0;
    let totalYellows = 0;
    let totalReds = 0;
    let totalInjuries = 0;
    let totalSubs = 0;

    for (let i = 0; i < games; i++) {
        const result = simulateMatch(teamA, teamB, options);
        totalGoals += result.scoreA + result.scoreB;
        totalYellows += result.stats.teamA.yellowCards + result.stats.teamB.yellowCards;
        totalReds += result.stats.teamA.redCards + result.stats.teamB.redCards;
        totalInjuries += result.stats.teamA.injuries + result.stats.teamB.injuries;
        totalSubs += result.stats.teamA.substitutions + result.stats.teamB.substitutions;

        if (result.scoreA > result.scoreB) winsA++;
        else if (result.scoreB > result.scoreA) winsB++;
        else draws++;
    }

    console.log(`\n=== ${title} (${games} games) ===`);
    console.log(`Matchup:      ${teamA.name} vs ${teamB.name}`);
    console.log(`Avg Goals:    ${(totalGoals / games).toFixed(2)}`);
    console.log(`${teamA.name} Wins: ${((winsA / games) * 100).toFixed(1)}%`);
    console.log(`Draws:        ${((draws / games) * 100).toFixed(1)}%`);
    console.log(`${teamB.name} Wins: ${((winsB / games) * 100).toFixed(1)}%`);
    console.log(
        `Avg Events:   Yellows=${(totalYellows / games).toFixed(2)} | Reds=${(totalReds / games).toFixed(2)} | Injuries=${(totalInjuries / games).toFixed(2)} | Subs=${(totalSubs / games).toFixed(2)}`
    );
}

function printSampleMatch(teamA, teamB) {
    const result = simulateMatch(teamA, teamB);
    console.log(`\n=== Sample Match Log ===`);
    console.log(
        `${result.teamA} (${result.tactics[result.teamA]}) vs ${result.teamB} (${result.tactics[result.teamB]})`
    );
    console.log(`Home Team: ${result.homeTeam} | Referee: ${result.referee}`);
    console.log(`Final Score: ${result.teamA} ${result.scoreA} - ${result.scoreB} ${result.teamB}`);
    console.log(`Events:`);
    for (const e of result.events) {
        if (e.type === "substitution") {
            console.log(`  [${e.minute}'] SUB (${e.team}): ${e.playerOut} -> ${e.playerIn} (${e.reason})`);
        } else if (e.type === "goal") {
            const assistText = e.assist ? ` (assist: ${e.assist})` : "";
            console.log(`  [${e.minute}'] GOAL (${e.team}): ${e.player}${assistText} [Score: ${e.score}]`);
        } else {
            const extra = e.reason ? ` (${e.reason})` : "";
            console.log(`  [${e.minute}'] ${e.type} (${e.team}): ${e.player}${extra}`);
        }
    }
}

if (require.main === module) {
    // Test 1: Strong vs Weak (random home & random tactics)
    runBenchmark("Strong vs Weak (Random Home & Tactics)", strongTeam, weakTeam, 1000);

    // Test 2: Equal teams (random home & random tactics -> symmetry check)
    runBenchmark(
        "Equal Teams (Random Home & Tactics)",
        strongTeam,
        { ...strongTeam, name: "Haifa Sharks B" },
        1000
    );

    // Test 3: Equal teams with fixed Home Advantage (both balanced)
    runBenchmark(
        "Home Advantage Check (Team A Always Home, Both Balanced)",
        strongTeam,
        { ...strongTeam, name: "Haifa Sharks B" },
        1000,
        { isTeamAHome: true, tacticA: "balanced", tacticB: "balanced" }
    );

    // Print one full sample match to inspect the event timeline
    printSampleMatch(strongTeam, weakTeam);
}

module.exports = { simulateMatch, calculateTeamRatings, TACTICS, MATCH_DURATION };