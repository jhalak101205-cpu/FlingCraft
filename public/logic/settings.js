// settings.js
// This file handles the Profile and Settings popups on the Home Page.

export function initHomeUI() {
    const profileBtn = document.querySelector(".btn-profile");
    const settingsBtn = document.querySelector(".btn-settings");
    
    const profilePopup = document.querySelector(".profile-overlay");
    const settingsPopup = document.querySelector(".settings-overlay");
    
    const closeBtns = document.querySelectorAll(".close-popup-btn");

    // Open Profile
    if (profileBtn && profilePopup) {
        profileBtn.addEventListener("click", () => {
            profilePopup.classList.add("is-visible");
        });
    }

    // Open Settings
    if (settingsBtn && settingsPopup) {
        settingsBtn.addEventListener("click", () => {
            settingsPopup.classList.add("is-visible");
        });
    }

    // Close any popup
    closeBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            if (profilePopup) profilePopup.classList.remove("is-visible");
            if (settingsPopup) settingsPopup.classList.remove("is-visible");
        });
    });
}
