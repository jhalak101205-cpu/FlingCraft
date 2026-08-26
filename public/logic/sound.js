// sound.js
// This file manages the game audio state (mute/unmute).
// Even though we don't have many sounds yet, we set up the system properly.

let isMuted = false;

/**
 * Toggles sound state and updates button icon
 */
export function toggleSound() {
    isMuted = !isMuted;
    
    // In a real game, this is where we would call AudioContext.suspend() or resume()
    console.log("Sound is now: " + (isMuted ? "MUTED" : "UNMUTED"));
    
    updateSoundUI();
    return isMuted;
}

/**
 * Updates the sound icon visually in the UI
 */
function updateSoundUI() {
    const soundBtn = document.querySelector(".sound-toggle-btn");
    if (!soundBtn) return;

    if (isMuted) {
        soundBtn.textContent = "🔈 OFF";
        soundBtn.classList.add("is-muted");
    } else {
        soundBtn.textContent = "🔊 ON";
        soundBtn.classList.remove("is-muted");
    }
}

/**
 * Setup the global sound trigger
 */
export function initSoundSystem() {
    const soundBtn = document.querySelector(".sound-toggle-btn");
    if (soundBtn) {
        soundBtn.addEventListener("click", toggleSound);
    }
}
