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
   * showWinPopup: Run this when the player destroys the tower!
   */
  function showWinPopup() {
    // 1. Update text to sound like a victory
    kickerBox.textContent = "Victory";
    titleBox.textContent = "LEVEL COMPLETE";
    subtitleBox.textContent = "Perfect shot! You've cleared the stronghold!";
    
    // 2. Make sure BOTH buttons are visible
    nextButton.style.display = "block";
    restartButton.textContent = "RESTART"; // Normal button text
    
    // 3. Show the whole thing
    showPopup();
  }

  /**
   * showRetryPopup: Run this when the bird stops but the tower is still standing.
   */
  function showRetryPopup() {
    // 1. Update text to suggest another try
    kickerBox.textContent = "Try Again";
    titleBox.textContent = "LEVEL FAILED";
    subtitleBox.textContent = "The tower is still standing! Give it another shot.";
    
    // 2. HIDE the "Next Level" button because they didn't win yet!
    nextButton.style.display = "none";
    restartButton.textContent = "RETRY"; // Change text to RETRY for clarity
    
    // 3. Show the whole thing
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
