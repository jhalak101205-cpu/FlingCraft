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
    if (isLoginMode) {
        // In login mode, username field holds either username or email
        if (!username || !password) {
            alert("Please enter your username/email and password!");
            return false;
        }
        if (password.length < 6) {
            alert("Password must be at least 6 characters!");
            return false;
        }
        return true;
    }

    // Register mode validation
    if (!username || !email || !password) {
        alert("Please fill in all fields!");
        return false;
    }

    // Email Format Check
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
        alert("Please enter a valid email address!");
        return false;
    }

    // Password Length Check
    if (password.length < 6) {
        alert("Password must be at least 6 characters!");
        return false;
    }

    return true;
}

export function logout() {
    localStorage.removeItem("gameUser");
    window.location.href = "/logout";
}

export function checkAuth() {
    const data = localStorage.getItem("gameUser");
    return data ? JSON.parse(data) : null;
}
