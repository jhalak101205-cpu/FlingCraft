// app.js
// The backend server entry point.
// Here we define the "paths" or "routes" for our website.

require('dotenv').config();
const express = require('express');
const app = express();
const path = require('path');
const bcrypt = require('bcryptjs'); // For scrambling passwords
const session = require('express-session'); // For keeping users logged in
const flash = require('connect-flash');
const passport = require('passport'); // The "Security Guard" for Auth
const LocalStrategy = require('passport-local').Strategy;
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const User = require('./models/User'); // Our Player blueprint
const validator = require('validator');
const mongoose = require('mongoose');

// --- DATABASE CONNECTION ---
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/AngryBird';
mongoose.connect(MONGODB_URI)
  .then(() => console.log("--- DATABASE CONNECTED SUCCESSFULLY ---"))
  .catch(err => console.error("!!! DATABASE CONNECTION ERROR !!!", err.message));

// --- CONFIGURATION ---

// Trust proxy for cloud deployments (Render, Heroku, etc.)
app.set('trust proxy', 1);

// 1. Body Parsers
app.use(express.urlencoded({ extended: true }));
app.use(express.json()); // Enable JSON parsing for fetch API requests

// 2. Setup Sessions
app.use(session({
  secret: process.env.SESSION_SECRET || 'arcade-secret-key',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 24 * 60 * 60 * 1000 }
}));

app.use(flash());

// 3. Setup Passport
app.use(passport.initialize());
app.use(passport.session());

// --- PASSPORT LOCAL STRATEGY (Username or Email + Password) ---
passport.use(new LocalStrategy({
  usernameField: 'username',
  passwordField: 'password'
}, async (usernameOrEmail, password, done) => {
  try {
    const cleanInput = (usernameOrEmail || '').trim();
    // Allow login with either username or email
    const user = await User.findOne({
      $or: [
        { email: cleanInput.toLowerCase() },
        { username: cleanInput }
      ]
    });

    if (!user) {
      return done(null, false, { message: 'Invalid username/email or password.' });
    }

    if (!user.password) {
      return done(null, false, { message: 'Please sign in with Google for this account.' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return done(null, false, { message: 'Invalid username/email or password.' });
    }

    return done(null, user);
  } catch (err) {
    return done(err);
  }
}));

// --- PASSPORT GOOGLE STRATEGY ---
passport.use(new GoogleStrategy({
  clientID: process.env.GOOGLE_CLIENT_ID || "GOOGLE_CLIENT_ID",
  clientSecret: process.env.GOOGLE_CLIENT_SECRET || "GOOGLE_CLIENT_SECRET",
  callbackURL: "/auth/google/callback"
},
  async (accessToken, refreshToken, profile, done) => {
    try {
      let user = await User.findOne({ googleId: profile.id });

      if (!user) {
        // Fallback or find by email if existing
        const email = profile.emails && profile.emails.length > 0 ? profile.emails[0].value : null;
        if (email) {
          user = await User.findOne({ email });
        }

        if (user) {
          user.googleId = profile.id;
          await user.save();
        } else {
          user = new User({
            username: profile.displayName || `Bird_${Math.floor(Math.random() * 10000)}`,
            email: email || `${profile.id}@google.user`,
            googleId: profile.id,
            isVerified: true
          });
          await user.save();
        }
      }
      return done(null, user);
    } catch (err) {
      return done(err, null);
    }
  }
));

// Decide what user info to store in the session
passport.serializeUser((user, done) => done(null, user.id));
passport.deserializeUser(async (id, done) => {
  try {
    const user = await User.findById(id);
    done(null, user);
  } catch (err) {
    done(err, null);
  }
});

// Middleware to expose flash messages and user data to all views
app.use((req, res, next) => {
  res.locals.success_msg = req.flash('success_msg');
  res.locals.error_msg = req.flash('error_msg');
  
  if (req.user) {
    const userData = {
      id: req.user._id,
      name: req.user.username,
      username: req.user.username,
      email: req.user.email,
      highScore: req.user.highScore || 0,
      latestScore: req.user.latestScore || 0,
      levelsDone: req.user.levelsCompleted || 0,
      history: req.user.matchHistory || []
    };
    res.locals.user = userData;
    req.session.user = userData;
  } else {
    res.locals.user = null;
    req.session.user = null;
  }
  next();
});

// Allow serving images, css, and js files from /public
app.use(express.static(path.join(__dirname, 'public')));

// Use EJS for dynamic views
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// --- AUTHENTICATION MIDDLEWARE ---
function isLoggedIn(req, res, next) {
  if (req.isAuthenticated && req.isAuthenticated()) {
    return next();
  }
  req.flash('error_msg', 'Please log in to play.');
  res.redirect("/login");
}

// --- GAME ROUTES ---

// Main entry point: requires authentication, sends to /levels
app.get('/', (req, res) => {
  if (req.isAuthenticated && req.isAuthenticated()) {
    return res.redirect('/levels');
  }
  res.redirect('/login');
});

// Primary Gameplay Route (Protected)
app.get('/game', isLoggedIn, (req, res) => {
  res.render("basic", {
    scriptFile: "main.js",
    levelName: "LEVEL 1",
    user: res.locals.user
  });
});

// Level 2 Route (Protected)
app.get('/level2', isLoggedIn, (req, res) => {
  res.render("level2", { user: res.locals.user });
});

// Levels Selection Route (Protected)
app.get('/levels', isLoggedIn, (req, res) => {
  const totalLevels = 10;
  const levelsDone = (req.user && req.user.levelsCompleted) ? req.user.levelsCompleted : 0;
  
  // Calculate match ratings / stars per level from user match history
  const levelStats = {};
  if (req.user && req.user.matchHistory && Array.isArray(req.user.matchHistory)) {
    req.user.matchHistory.forEach(match => {
      if (match.level) {
        let stars = 1;
        if (match.score >= 3000) stars = 3;
        else if (match.score >= 1500) stars = 2;

        if (!levelStats[match.level] || match.score > levelStats[match.level].bestScore) {
          levelStats[match.level] = {
            bestScore: match.score,
            stars: stars
          };
        }
      }
    });
  }

  // Construct levels list
  const levels = [];
  for (let i = 1; i <= totalLevels; i++) {
    const isCompleted = i <= levelsDone;
    const isUnlocked = i === 1 || i <= (levelsDone + 1);
    const isCurrent = !isCompleted && isUnlocked;
    
    let stars = 0;
    if (isCompleted) {
      stars = (levelStats[i] && levelStats[i].stars) ? levelStats[i].stars : (i === 1 ? 3 : 2);
    }

    let url = '/comingsoon';
    if (i === 1) url = '/game';
    else if (i === 2) url = '/level2';

    levels.push({
      levelNumber: i,
      isUnlocked,
      isCompleted,
      isCurrent,
      stars,
      url
    });
  }

  res.render("levels", {
    user: res.locals.user,
    levels,
    totalLevels,
    levelsDone
  });
});

// --- CUSTOM LEVEL BUILDER ROUTES ---

// 1. Level Builder Studio (Protected)
app.get('/builder', isLoggedIn, (req, res) => {
  res.render("builder", { user: res.locals.user });
});

// 2. Deploy Custom Level Action
app.post('/deploy-level', isLoggedIn, (req, res) => {
  try {
    const { blocks } = req.body;
    req.session.customLevel = {
      blocks: Array.isArray(blocks) ? blocks : [],
      createdAt: new Date()
    };
    res.json({ success: true, redirect: '/custom-game' });
  } catch (err) {
    console.error("Deploy Level Error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 3. Playable Custom Level Route (Protected)
app.get('/custom-game', isLoggedIn, (req, res) => {
  const customLevel = req.session.customLevel || { blocks: [] };
  res.render("custom_game", {
    user: res.locals.user,
    levelName: "CUSTOM LEVEL",
    customBlocks: customLevel.blocks
  });
});

// --- AUTH & PROFILE ROUTES ---

// User Login Page (Frontend view)
app.get('/login', (req, res) => {
  if (req.isAuthenticated && req.isAuthenticated()) {
    return res.redirect("/levels");
  }
  res.render("login");
});

// [BACKEND] Login Action with Passport Local Strategy
app.post('/login', (req, res, next) => {
  // Support forms sending identifier as 'username' or 'email'
  if (!req.body.username && req.body.email) {
    req.body.username = req.body.email;
  }

  passport.authenticate('local', (err, user, info) => {
    if (err) {
      console.error("Login Error:", err);
      req.flash('error_msg', 'An error occurred during login.');
      return res.redirect('/login');
    }
    if (!user) {
      req.flash('error_msg', info && info.message ? info.message : 'Invalid username/email or password.');
      return res.redirect('/login');
    }
    req.logIn(user, (loginErr) => {
      if (loginErr) {
        console.error("Session Error:", loginErr);
        req.flash('error_msg', 'Could not establish login session.');
        return res.redirect('/login');
      }
      req.flash('success_msg', `Welcome back, ${user.username}!`);
      return res.redirect('/levels');
    });
  })(req, res, next);
});

// [BACKEND] Register Action with Passport
app.post('/register', async (req, res, next) => {
  try {
    const { username, email, password } = req.body;

    if (!username || !email || !password) {
      req.flash('error_msg', 'Please fill in all fields.');
      return res.redirect('/login');
    }

    const cleanUsername = username.trim();
    const cleanEmail = email.toLowerCase().trim();

    // 1. Validate email format
    if (!validator.isEmail(cleanEmail)) {
      req.flash('error_msg', 'Please enter a valid email address.');
      return res.redirect('/login');
    }

    // 2. Validate password length
    if (password.length < 6) {
      req.flash('error_msg', 'Password must be at least 6 characters long.');
      return res.redirect('/login');
    }

    // 3. Check for existing username or email
    const existingUser = await User.findOne({
      $or: [{ email: cleanEmail }, { username: cleanUsername }]
    });

    if (existingUser) {
      if (existingUser.email === cleanEmail) {
        req.flash('error_msg', 'Email is already registered. Please log in.');
      } else {
        req.flash('error_msg', 'Username is already taken. Please choose another.');
      }
      return res.redirect('/login');
    }

    // 4. Hash password and save new User
    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = new User({
      username: cleanUsername,
      email: cleanEmail,
      password: hashedPassword,
      isVerified: true
    });

    await newUser.save();
    console.log(`User created: ${cleanUsername} (${cleanEmail})`);

    // 5. Automatically log the user in
    req.logIn(newUser, (err) => {
      if (err) {
        req.flash('success_msg', 'Registration successful! Please log in.');
        return res.redirect('/login');
      }
      req.flash('success_msg', `Welcome to FlingCraft, ${newUser.username}!`);
      return res.redirect('/levels');
    });

  } catch (err) {
    console.error("Register Error:", err);
    req.flash('error_msg', 'Registration failed: ' + (err.message || 'Server error'));
    res.redirect("/login");
  }
});

// --- GOOGLE AUTH ROUTES ---

// 1. Kick off Google login
app.get('/auth/google', passport.authenticate('google', { scope: ['profile', 'email'] }));

// 2. Google OAuth callback
app.get('/auth/google/callback',
  passport.authenticate('google', { 
    failureRedirect: '/login',
    failureFlash: 'Google authentication failed.'
  }),
  (req, res) => {
    req.flash('success_msg', `Welcome back, ${req.user.username}!`);
    res.redirect('/levels');
  }
);

// User Profile Page (Protected)
app.get('/profile', isLoggedIn, (req, res) => {
  res.render("profile", { user: res.locals.user });
});

// Logout Route
app.get('/logout', (req, res, next) => {
  req.logout((err) => {
    if (err) {
      console.error("Logout error:", err);
    }
    req.session.destroy(() => {
      res.redirect("/login");
    });
  });
});

// Update High Score & Level Progress Route (Protected)
app.post('/update-score', isLoggedIn, async (req, res) => {
  try {
    const { score, level } = req.body;
    const userId = req.user._id;

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ success: false });

    let updated = false;

    // 1. Update Latest Score
    if (score !== undefined) {
      const numericScore = Number(score);
      user.latestScore = numericScore;
      updated = true;
    }

    // 2. Update High Score
    if (score !== undefined) {
      const numericScore = Number(score);
      if (numericScore > user.highScore) {
        user.highScore = numericScore;
        updated = true;
      }
    }

    // 3. Update Levels Completed
    if (level && Number(level) > user.levelsCompleted) {
      user.levelsCompleted = Number(level);
      updated = true;
    }

    // 4. Record the match in history
    if (score !== undefined) {
      const numericScore = Number(score);
      user.matchHistory.unshift({ score: numericScore, level: Number(level) || 1 });
      if (user.matchHistory.length > 5) user.matchHistory.pop();
      updated = true;
    }

    if (updated) {
      await user.save();
      console.log(`--- MATCH RECORDED for ${user.username} ---`);
    }

    res.json({
      success: true,
      id: user._id,
      name: user.username,
      email: user.email,
      highScore: user.highScore,
      latestScore: user.latestScore,
      levelsDone: user.levelsCompleted,
      history: user.matchHistory
    });
  } catch (err) {
    console.error("Score Update Error:", err);
    res.status(500).json({ success: false });
  }
});

// --- MISC ROUTES ---

// Coming Soon transition page (Protected)
app.get('/comingsoon', isLoggedIn, (req, res) => {
  res.render("comingsoon", { user: res.locals.user });
});

// START THE SERVER
const PORT = process.env.PORT || 7001;
app.listen(PORT, () => {
  console.log(`--- FLINGCRAFT SYSTEM ONLINE AT PORT ${PORT} ---`);
  console.log(`Visit: http://localhost:${PORT}`);
});