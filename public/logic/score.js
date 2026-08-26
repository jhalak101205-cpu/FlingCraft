// score.js
// This file handles the logic for earning and displaying points.
// Structuring it this way makes it easy for a beginner backend developer to connect a database later.

let currentScore = 0;

/**
 * adds points based on game actions (like tower blocks falling)
 * @param {number} points - We gain 10 points per collapsed block!
 */
export function addScore(points) {
    currentScore += points;
    updateScoreUI();
}

/**
 * Resets score to zero (useful when restarting a level)
 */
export function resetScore() {
    currentScore = 0;
    updateScoreUI();
}

/**
 * Updates the screen displays (HUD and Popups)
 */
export function updateScoreUI() {
    const scoreVal = document.querySelector(".score-value");
    const popupScoreVal = document.querySelector(".popup-score-value");

    if (scoreVal) scoreVal.textContent = currentScore;
    if (popupScoreVal) popupScoreVal.textContent = currentScore;
}

/**
 * backend connection.
 * Sends 'currentScore' and the current level to a Node.js route to save in MongoDB.
 */
export async function saveScoreToDatabase(levelNumber = 1) {
    console.log(`Saving Score (${currentScore}) and Level (${levelNumber}) to the database...`);
    
    const user = localStorage.getItem("gameUser");
    let userData = user ? JSON.parse(user) : {};

    try {
        const response = await fetch('/update-score', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                score: currentScore,
                level: levelNumber 
            })
        });

        const result = await response.json();
        if (result.success) {
            console.log("DATABASE SYNC SUCCESS.");
            
            // Sync local storage so UI remains accurate
            userData.id = result.id || userData.id;
            userData.name = result.name || userData.name || "Hero";
            userData.email = result.email || userData.email;
            userData.highScore = result.highScore;
            userData.latestScore = result.latestScore;
            userData.levelsDone = result.levelsDone;
            userData.history = result.history; // Save the new history!
            
            localStorage.setItem("gameUser", JSON.stringify(userData));
        }
    } catch (err) {
        console.error("Failed to connect to backend score system:", err);
    }
}

// Beginner Tip:
// Keeping 'currentScore' in a variable here is called "Frontend State".
// When we refresh, this variable is lost. That's why we eventually need a Database.
