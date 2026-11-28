// popup.js
// This file ONLY handles popup UI behavior (showing/hiding things).
// It was created for beginners to keep "Game Logic" and "UI Style" separate.

export function initLevelCompletePopup(options = {}) {
  // 1. Find all the UI elements we need from the HTML (DOM)
  const popupOverlay = document.querySelector(".level-complete-overlay");
  const kickerBox = document.querySelector(".popup-kicker");
  const titleBox = document.querySelector(".popup-title");
  const subtitleBox = document.querySelector(".popup-subtitle");
  
  // The two buttons
  const nextButton = document.querySelector(".game-btn-next");
  const restartButton = document.querySelector(".game-btn-restart");

  // If any element is missing, we stop here so the game doesn't crash.
  if (!popupOverlay || !nextButton || !restartButton) {
    console.warn("Popup UI elements are missing in the DOM.");
    return { 
      showWinPopup: () => {}, 
      showRetryPopup: () => {} 
    };
  }

  // Next Level URL comes from outside (passed in from main.js)
  const nextLevelUrl = options.nextLevelUrl || "/level2";

  // --- INTERNAL HELPER FUNCTIONS ---

  function showPopup() {
    popupOverlay.classList.add("is-visible");
  }

  function hidePopup() {
    popupOverlay.classList.remove("is-visible");
  }

  // --- BUTTON CLICKS ---

  // RESTART button always reloads the current page (Level 1 again)
  restartButton.addEventListener("click", function () {
    window.location.reload();
  });

  // NEXT LEVEL button takes the user to the next scene/url
  nextButton.addEventListener("click", function () {
    window.location.href = nextLevelUrl;
  });

  // --- EXPORTED PUBLIC METHODS ---
  // These are the methods main.js will call.

  /**
   * showWinPopup: Run this when the player beats the target / high score!
   */
  function showWinPopup(details = {}) {
    const { score, targetScore, isNewHigh } = details;
    kickerBox.textContent = isNewHigh ? "New High Score!" : "Victory";
    titleBox.textContent = "LEVEL COMPLETE";
    if (score !== undefined && targetScore !== undefined) {
      subtitleBox.textContent = `Awesome shot! You scored ${score} pts (Target to beat: ${targetScore} pts) and unlocked the next level!`;
    } else {
      subtitleBox.textContent = "Perfect shot! You beat your target score and cleared the stronghold!";
    }
    
    // Make sure BOTH buttons are visible
    nextButton.style.display = "inline-block";
    restartButton.textContent = "RESTART";
    
    showPopup();
  }

  /**
   * showRetryPopup: Run this when the player didn't beat the required target / high score.
   */
  function showRetryPopup(details = {}) {
    const { score, targetScore } = details;
    kickerBox.textContent = "Challenge Failed";
    titleBox.textContent = "TRY AGAIN";
    if (score !== undefined && targetScore !== undefined) {
      const needed = Math.max(1, targetScore - score);
      subtitleBox.textContent = `You scored ${score} pts, but you need ${targetScore} pts to pass (${needed} more pts). Knock down more blocks!`;
    } else {
      subtitleBox.textContent = "You didn't beat the target high score yet! Give it another shot.";
    }
    
    // HIDE the "Next Level" button because they didn't pass the score requirement!
    nextButton.style.display = "none";
    restartButton.textContent = "RETRY";
    
    showPopup();
  }

  // Keep it hidden when the game first starts
  hidePopup();

  // We return these two functions so main.js can use them.
  return { 
    showWinPopup, 
    showRetryPopup 
  };
}
