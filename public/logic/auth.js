// auth.js
// This file handles frontend authentication and validation.

/**
 * Validates the login/register inputs
 * @param {string} username 
 * @param {string} email 
 * @param {string} password 
 * @param {boolean} isLoginMode
 */
export function validateForm(username, email, password, isLoginMode = false) {
    const cleanUser = (username || "").trim();
    const cleanEmail = (email || "").trim();

    if (isLoginMode) {
        // In login mode, username field holds either username or email
        if (!cleanUser || !password) {
            return { valid: false, message: "Please enter your username/email and password." };
        }
        return { valid: true };
    }

    // Register mode validation
    if (!cleanUser || !cleanEmail || !password) {
        return { valid: false, message: "Please fill in all fields." };
    }

    if (cleanUser.length < 3 || cleanUser.length > 24) {
        return { valid: false, message: "Username must be between 3 and 24 characters." };
    }

    // Email Format Check
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
        return { valid: false, message: "Please enter a valid email address." };
    }

    // Password Length Check
    if (password.length < 6) {
        return { valid: false, message: "Password must be at least 6 characters." };
    }

    return { valid: true };
}

export function logout() {
    localStorage.removeItem("gameUser");
    window.location.href = "/logout";
}

export function checkAuth() {
    const data = localStorage.getItem("gameUser");
    return data ? JSON.parse(data) : null;
}
