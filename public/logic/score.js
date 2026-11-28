// score.js
// Handles earning points, tracking target / high scores, and syncing with the backend.

let currentScore = 0;

/**
 * Adds points based on game actions (block impact, dislodged blocks, collapse bonus)
 * @param {number} points
 */
export function addScore(points) {
    currentScore += Math.round(points);
    updateScoreUI();
}

/**
 * Returns the current score in the active round
 */
export function getScore() {
    return currentScore;
}

/**
 * Resets score to zero when starting or restarting a level
 */
export function resetScore() {
    currentScore = 0;
    updateScoreUI();
}

/**
 * Computes the target score the player must reach/beat to advance to the next level.
 * Rule:
 * - If the player already has a best score on this level (or highScore), target is to beat/match a fair challenge threshold.
 * - First time on a level: a reasonable baseline target (e.g. Level 1 = 350, Level 2 = 450).
 * - Replaying a level: beat your personal best for this level (capped at a reasonable ceiling so a near-perfect run is still repeatable!).
 */
export function getTargetScore(levelNumber = 1) {
    const baseTarget = levelNumber === 1 ? 350 : (levelNumber === 2 ? 500 : 400);
    const maxCap = levelNumber === 1 ? 850 : (levelNumber === 2 ? 1250 : 1000);

    try {
        const raw = localStorage.getItem("gameUser");
        if (!raw) return baseTarget;
        const user = JSON.parse(raw);

        // Find best score achieved on this specific level from history
        let levelBest = 0;
        if (Array.isArray(user.history)) {
            for (const m of user.history) {
                if (Number(m.level) === Number(levelNumber) && Number(m.score) > levelBest) {
                    levelBest = Number(m.score);
                }
            }
        }

        // If they haven't set a valid best on this level yet, use the level's baseTarget
        // or their previous level high score if reasonable
        if (levelBest < baseTarget) {
            return baseTarget;
        }

        // Challenge them to beat their level best, capped so a max possible score never soft-locks them
        return Math.min(levelBest, maxCap);
    } catch (e) {
        return baseTarget;
    }
}

/**
 * Updates the screen displays (HUD and Popups)
 */
export function updateScoreUI(levelNumber = null) {
    const scoreVal = document.querySelector(".score-value");
    const popupScoreVal = document.querySelector(".popup-score-value");
    const targetVal = document.querySelector(".target-score-value");

    if (scoreVal) scoreVal.textContent = currentScore;
    if (popupScoreVal) popupScoreVal.textContent = currentScore;
    if (targetVal && levelNumber !== null) {
        targetVal.textContent = getTargetScore(levelNumber);
    }
}

/**
 * Sends 'currentScore', 'level', and 'passed' flag to the backend to save in MongoDB.
 */
export async function saveScoreToDatabase(levelNumber = 1, passed = false) {
    const user = localStorage.getItem("gameUser");
    let userData = user ? JSON.parse(user) : {};

    try {
        const response = await fetch('/update-score', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                score: currentScore,
                level: levelNumber,
                passed: Boolean(passed)
            })
        });

        const result = await response.json();
        if (result.success) {
            userData.id = result.id || userData.id;
            userData.name = result.name || userData.name || "Hero";
            userData.email = result.email || userData.email;
            userData.highScore = result.highScore;
            userData.latestScore = result.latestScore;
            userData.levelsDone = result.levelsDone;
            userData.history = result.history;

            localStorage.setItem("gameUser", JSON.stringify(userData));
        }
        return result;
    } catch (err) {
        console.error("Failed to connect to backend score system:", err);
        return { success: false };
    }
}
