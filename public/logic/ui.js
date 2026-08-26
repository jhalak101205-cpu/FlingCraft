// ui.js
// This file handles generic UI updates as the player progresses.

/**
 * Dynamically updates the level text on the HUD.
 * Useful if you want to switch levels without refreshing the page!
 * @param {string} levelName - Example: "LEVEL 5"
 */
export function updateLevelUI(levelName) {
    const levelDisplay = document.querySelector(".level-number");
    if (levelDisplay) {
        levelDisplay.textContent = levelName;
    }
}

// Beginner Note: 
// This function uses document.querySelector to find the container
// and .textContent to safely change the words inside it.
