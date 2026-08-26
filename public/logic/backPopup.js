// backPopup.js
// This module handles ONLY browser back-button confirmation UI logic.
// It is intentionally separate from Matter.js game physics files.

export function initBackButtonConfirmation(options = {}) {
  const overlay = document.querySelector(".back-confirm-overlay");
  const homeButton = document.querySelector(".back-home-btn");
  const cancelButton = document.querySelector(".back-cancel-btn");
  const homeUrl = options.homeUrl || "/";

  if (!overlay || !homeButton || !cancelButton) {
    console.warn("Back confirmation popup elements are missing.");
    return;
  }

  // Popup state flag:
  // true  -> popup currently visible
  // false -> popup hidden
  let isPopupOpen = false;

  function showPopup() {
    overlay.classList.add("is-visible");
    isPopupOpen = true;
  }

  function hidePopup() {
    overlay.classList.remove("is-visible");
    isPopupOpen = false;
  }

  // Keep popup hidden on first load.
  hidePopup();

  // Why we push state:
  // We add one extra history entry so when user presses browser back,
  // we can intercept that event and show our custom in-game popup first.
  window.history.pushState({ backGuard: true }, "", window.location.href);

  // Event listener basics:
  // popstate runs whenever browser history changes (back/forward button).
  window.addEventListener("popstate", function () {
    // Do not navigate away immediately.
    // Show popup and re-add guard state so user stays on page.
    if (!isPopupOpen) {
      showPopup();
    }
    window.history.pushState({ backGuard: true }, "", window.location.href);
  });

  // Home Page button:
  // leave current level and go to home route.
  homeButton.addEventListener("click", function () {
    window.location.href = homeUrl;
  });

  // Cancel button:
  // close popup and continue current gameplay.
  cancelButton.addEventListener("click", function () {
    hidePopup();
  });
}
