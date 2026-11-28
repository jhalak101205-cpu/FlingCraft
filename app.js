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
const CustomLevel = require('./models/CustomLevel'); // Community deployed levels
const validator = require('validator');
const mongoose = require('mongoose');

// --- DATABASE CONNECTION ---
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/AngryBird';
let isMongoConnected = false;

mongoose.connect(MONGODB_URI, {
  serverSelectionTimeoutMS: 3000,
  connectTimeoutMS: 3000
})
  .then(() => {
    isMongoConnected = true;
    console.log("--- DATABASE CONNECTED SUCCESSFULLY ---");
  })
  .catch(err => {
    isMongoConnected = false;
    console.warn("!!! MONGODB UNAVAILABLE - FALLING BACK TO LOCAL USER STORE !!!", err.message);
  });

mongoose.connection.on('connected', () => { isMongoConnected = true; });
mongoose.connection.on('disconnected', () => { isMongoConnected = false; });
mongoose.connection.on('error', () => { isMongoConnected = false; });

// --- UNIFIED USER STORE (MongoDB with seamless local JSON fallback) ---
const fs = require('fs');
const LOCAL_USERS_FILE = path.join(__dirname, '.local-users.json');

function loadLocalUsers() {
  try {
    if (fs.existsSync(LOCAL_USERS_FILE)) {
      return JSON.parse(fs.readFileSync(LOCAL_USERS_FILE, 'utf8'));
    }
  } catch (e) {
    console.error("Failed to read local user store:", e.message);
  }
  return [];
}

function saveLocalUsers(users) {
  try {
    fs.writeFileSync(LOCAL_USERS_FILE, JSON.stringify(users, null, 2), 'utf8');
  } catch (e) {
    console.error("Failed to write local user store:", e.message);
  }
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const UserStore = {
  isDbReady() {
    return isMongoConnected && mongoose.connection.readyState === 1;
  },

  async findByIdentifier(identifier) {
    const clean = (identifier || '').trim();
    if (!clean) return null;
    const lower = clean.toLowerCase();

    if (this.isDbReady()) {
      return await User.findOne({
        $or: [
          { email: lower },
          { username: { $regex: new RegExp(`^${escapeRegex(clean)}$`, 'i') } }
        ]
      });
    }

    const users = loadLocalUsers();
    return users.find(u =>
      (u.email && u.email.toLowerCase() === lower) ||
      (u.username && u.username.toLowerCase() === lower)
    ) || null;
  },

  async findExisting(username, email) {
    const cleanUser = (username || '').trim();
    const cleanEmail = (email || '').toLowerCase().trim();

    if (this.isDbReady()) {
      return await User.findOne({
        $or: [
          { email: cleanEmail },
          { username: { $regex: new RegExp(`^${escapeRegex(cleanUser)}$`, 'i') } }
        ]
      });
    }

    const users = loadLocalUsers();
    return users.find(u =>
      (u.email && u.email.toLowerCase() === cleanEmail) ||
      (u.username && u.username.toLowerCase() === cleanUser.toLowerCase())
    ) || null;
  },

  async findByGoogleOrEmail(googleId, email) {
    const cleanEmail = email ? email.toLowerCase().trim() : null;

    if (this.isDbReady()) {
      let user = await User.findOne({ googleId });
      if (!user && cleanEmail) {
        user = await User.findOne({ email: cleanEmail });
      }
      return user;
    }

    const users = loadLocalUsers();
    return users.find(u =>
      u.googleId === googleId || (cleanEmail && u.email && u.email.toLowerCase() === cleanEmail)
    ) || null;
  },

  async findById(id) {
    if (!id) return null;
    const strId = String(id);

    if (this.isDbReady() && mongoose.Types.ObjectId.isValid(strId)) {
      const dbUser = await User.findById(strId);
      if (dbUser) return dbUser;
    }

    const users = loadLocalUsers();
    return users.find(u => String(u._id) === strId) || null;
  },

  async create(data) {
    if (this.isDbReady()) {
      const newUser = new User({
        username: data.username.trim(),
        email: data.email.toLowerCase().trim(),
        password: data.password || undefined,
        googleId: data.googleId || undefined,
        highScore: data.highScore || 0,
        latestScore: data.latestScore || 0,
        levelsCompleted: data.levelsCompleted || 0,
        matchHistory: data.matchHistory || [],
        isVerified: true
      });
      await newUser.save();
      return newUser;
    }

    const users = loadLocalUsers();
    const newUser = {
      _id: new mongoose.Types.ObjectId().toString(),
      username: data.username.trim(),
      email: data.email.toLowerCase().trim(),
      password: data.password || null,
      googleId: data.googleId || null,
      highScore: data.highScore || 0,
      latestScore: data.latestScore || 0,
      levelsCompleted: data.levelsCompleted || 0,
      matchHistory: data.matchHistory || [],
      isVerified: true,
      createdAt: new Date().toISOString()
    };
    users.push(newUser);
    saveLocalUsers(users);
    return newUser;
  },

  async save(user) {
    if (this.isDbReady() && typeof user.save === 'function') {
      await user.save();
      return user;
    }

    const users = loadLocalUsers();
    const idx = users.findIndex(u => String(u._id) === String(user._id));
    if (idx !== -1) {
      users[idx] = { ...users[idx], ...user };
    } else {
      users.push(user);
    }
    saveLocalUsers(users);
    return user;
  }
};

function isGoogleConfigured() {
  const id = process.env.GOOGLE_CLIENT_ID;
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  return Boolean(
    id && secret &&
    id !== 'GOOGLE_CLIENT_ID' &&
    id !== 'your_google_client_id_here' &&
    secret !== 'GOOGLE_CLIENT_SECRET' &&
    secret !== 'your_google_client_secret_here'
  );
}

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
    if (!cleanInput || !password) {
      return done(null, false, { message: 'Please enter both your username/email and password.' });
    }

    // Allow login with either username or email (case-insensitive)
    const user = await UserStore.findByIdentifier(cleanInput);

    if (!user) {
      return done(null, false, { message: 'Invalid username/email or password.' });
    }

    if (!user.password) {
      return done(null, false, { message: 'This account uses Google Sign-In. Please sign in with Google.' });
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
      const email = profile.emails && profile.emails.length > 0 ? profile.emails[0].value : null;
      let user = await UserStore.findByGoogleOrEmail(profile.id, email);

      if (user) {
        if (!user.googleId) {
          user.googleId = profile.id;
          await UserStore.save(user);
        }
      } else {
        let baseName = (profile.displayName || 'Bird').trim().replace(/\s+/g, '_');
        const existingName = await UserStore.findByIdentifier(baseName);
        if (existingName) {
          baseName = `${baseName}_${Math.floor(1000 + Math.random() * 9000)}`;
        }
        user = await UserStore.create({
          username: baseName,
          email: email || `${profile.id}@google.user`,
          googleId: profile.id,
          isVerified: true
        });
      }
      return done(null, user);
    } catch (err) {
      return done(err, null);
    }
  }
));

// Decide what user info to store in the session
passport.serializeUser((user, done) => done(null, String(user._id || user.id)));
passport.deserializeUser(async (id, done) => {
  try {
    const user = await UserStore.findById(id);
    if (!user) {
      return done(null, false);
    }
    done(null, user);
  } catch (err) {
    done(null, false);
  }
});

// Middleware to expose flash messages and user data to all views
app.use((req, res, next) => {
  res.locals.success_msg = req.flash('success_msg');
  res.locals.error_msg = req.flash('error_msg');
  res.locals.googleEnabled = isGoogleConfigured();
  
  if (req.user) {
    const userData = {
      id: String(req.user._id || req.user.id),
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

// Allow serving images, css, and js files from /public (do not redirect directories like /levels that conflict with routes)
app.use(express.static(path.join(__dirname, 'public'), { redirect: false }));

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
        if (match.score >= 850) stars = 3;
        else if (match.score >= 550) stars = 2;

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

// --- CUSTOM LEVEL BUILDER & COMMUNITY ROUTES ---

const LOCAL_LEVELS_FILE = path.join(__dirname, '.local-custom-levels.json');

function loadLocalLevels() {
  try {
    if (fs.existsSync(LOCAL_LEVELS_FILE)) {
      return JSON.parse(fs.readFileSync(LOCAL_LEVELS_FILE, 'utf8'));
    }
  } catch (e) {
    console.error("Failed to read local levels:", e.message);
  }
  return [];
}

function saveLocalLevels(levels) {
  try {
    fs.writeFileSync(LOCAL_LEVELS_FILE, JSON.stringify(levels, null, 2), 'utf8');
  } catch (e) {
    console.error("Failed to write local levels:", e.message);
  }
}

const SEED_CUSTOM_LEVELS = [
  {
    title: "FORTRESS OF DOOM",
    creatorId: "seed_1",
    creatorName: "KING_SLING",
    blocks: [
      { id: "s1", type: "wood_v", x: 340, y: 295, width: 20, height: 90, offsetFromGround: 45 },
      { id: "s2", type: "wood_v", x: 400, y: 295, width: 20, height: 90, offsetFromGround: 45 },
      { id: "s3", type: "wood_v", x: 460, y: 295, width: 20, height: 90, offsetFromGround: 45 },
      { id: "s4", type: "tnt", x: 370, y: 317, width: 45, height: 45, offsetFromGround: 22.5 },
      { id: "s5", type: "tnt", x: 430, y: 317, width: 45, height: 45, offsetFromGround: 22.5 },
      { id: "s6", type: "wood_h", x: 370, y: 240, width: 120, height: 20, offsetFromGround: 100 },
      { id: "s7", type: "wood_h", x: 430, y: 240, width: 120, height: 20, offsetFromGround: 100 },
      { id: "s8", type: "wood_v", x: 360, y: 185, width: 20, height: 90, offsetFromGround: 155 },
      { id: "s9", type: "wood_v", x: 440, y: 185, width: 20, height: 90, offsetFromGround: 155 },
      { id: "s10", type: "tnt", x: 400, y: 207, width: 45, height: 45, offsetFromGround: 132.5 },
      { id: "s11", type: "wood_h", x: 400, y: 130, width: 120, height: 20, offsetFromGround: 210 },
      { id: "s12", type: "wood_box", x: 400, y: 100, width: 40, height: 40, offsetFromGround: 240 }
    ],
    plays: 28,
    clears: 21,
    attempts: 27,
    ratings: [
      { userId: "u1", username: "Red", stars: 5, difficulty: 3 },
      { userId: "u2", username: "Chuck", stars: 5, difficulty: 4 },
      { userId: "u3", username: "Bomb", stars: 5, difficulty: 3 }
    ],
    avgRating: 5.0,
    avgDifficulty: 3.3
  },
  {
    title: "IRON CITADEL (IMPOSSIBLE)",
    creatorId: "seed_2",
    creatorName: "SIEGE_MASTER",
    blocks: [
      { id: "h1", type: "wood_v", x: 300, y: 295, width: 20, height: 90, offsetFromGround: 45 },
      { id: "h2", type: "wood_v", x: 360, y: 295, width: 20, height: 90, offsetFromGround: 45 },
      { id: "h3", type: "wood_v", x: 420, y: 295, width: 20, height: 90, offsetFromGround: 45 },
      { id: "h4", type: "wood_v", x: 480, y: 295, width: 20, height: 90, offsetFromGround: 45 },
      { id: "h5", type: "wood_box", x: 330, y: 320, width: 40, height: 40, offsetFromGround: 20 },
      { id: "h6", type: "wood_box", x: 390, y: 320, width: 40, height: 40, offsetFromGround: 20 },
      { id: "h7", type: "wood_box", x: 450, y: 320, width: 40, height: 40, offsetFromGround: 20 },
      { id: "h8", type: "wood_h", x: 340, y: 240, width: 120, height: 20, offsetFromGround: 100 },
      { id: "h9", type: "wood_h", x: 440, y: 240, width: 120, height: 20, offsetFromGround: 100 },
      { id: "h10", type: "wood_v", x: 330, y: 185, width: 20, height: 90, offsetFromGround: 155 },
      { id: "h11", type: "wood_v", x: 390, y: 185, width: 20, height: 90, offsetFromGround: 155 },
      { id: "h12", type: "wood_v", x: 450, y: 185, width: 20, height: 90, offsetFromGround: 155 },
      { id: "h13", type: "wood_h", x: 390, y: 130, width: 120, height: 20, offsetFromGround: 210 },
      { id: "h14", type: "tnt", x: 450, y: 97, width: 45, height: 45, offsetFromGround: 242.5 }
    ],
    plays: 34,
    clears: 7,
    attempts: 32,
    ratings: [
      { userId: "u1", username: "Red", stars: 4, difficulty: 5 },
      { userId: "u2", username: "Chuck", stars: 5, difficulty: 5 },
      { userId: "u4", username: "Matilda", stars: 4, difficulty: 5 }
    ],
    avgRating: 4.3,
    avgDifficulty: 5.0
  },
  {
    title: "TNT CHAIN REACTION",
    creatorId: "seed_3",
    creatorName: "BOOM_BIRD",
    blocks: [
      { id: "t1", type: "tnt", x: 340, y: 317, width: 45, height: 45, offsetFromGround: 22.5 },
      { id: "t2", type: "tnt", x: 400, y: 317, width: 45, height: 45, offsetFromGround: 22.5 },
      { id: "t3", type: "tnt", x: 460, y: 317, width: 45, height: 45, offsetFromGround: 22.5 },
      { id: "t4", type: "wood_h", x: 370, y: 285, width: 120, height: 20, offsetFromGround: 55 },
      { id: "t5", type: "wood_h", x: 430, y: 285, width: 120, height: 20, offsetFromGround: 55 },
      { id: "t6", type: "tnt", x: 370, y: 252, width: 45, height: 45, offsetFromGround: 87.5 },
      { id: "t7", type: "tnt", x: 430, y: 252, width: 45, height: 45, offsetFromGround: 87.5 },
      { id: "t8", type: "wood_h", x: 400, y: 220, width: 120, height: 20, offsetFromGround: 120 },
      { id: "t9", type: "tnt", x: 400, y: 187, width: 45, height: 45, offsetFromGround: 152.5 }
    ],
    plays: 42,
    clears: 39,
    attempts: 40,
    ratings: [
      { userId: "u1", username: "Red", stars: 5, difficulty: 1 },
      { userId: "u3", username: "Bomb", stars: 5, difficulty: 2 }
    ],
    avgRating: 5.0,
    avgDifficulty: 1.5
  }
];

const CustomLevelStore = {
  isDbReady() {
    return isMongoConnected && mongoose.connection.readyState === 1;
  },

  async ensureSeeded() {
    if (this.isDbReady()) {
      const count = await CustomLevel.countDocuments();
      if (count === 0) {
        await CustomLevel.insertMany(SEED_CUSTOM_LEVELS);
      }
      return;
    }
    const local = loadLocalLevels();
    if (local.length === 0) {
      const seeded = SEED_CUSTOM_LEVELS.map(s => ({
        ...s,
        _id: new mongoose.Types.ObjectId().toString(),
        createdAt: new Date().toISOString()
      }));
      saveLocalLevels(seeded);
    }
  },

  async listAll() {
    await this.ensureSeeded();
    if (this.isDbReady()) {
      const docs = await CustomLevel.find().sort({ createdAt: -1 }).lean();
      return docs;
    }
    return loadLocalLevels().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  },

  async findById(id) {
    if (!id) return null;
    await this.ensureSeeded();
    const strId = String(id);
    if (this.isDbReady() && mongoose.Types.ObjectId.isValid(strId)) {
      return await CustomLevel.findById(strId);
    }
    const local = loadLocalLevels();
    return local.find(l => String(l._id) === strId) || null;
  },

  async create(data) {
    if (this.isDbReady()) {
      const doc = new CustomLevel(data);
      await doc.save();
      return doc.toObject();
    }
    const local = loadLocalLevels();
    const doc = {
      _id: new mongoose.Types.ObjectId().toString(),
      title: data.title || 'Untitled Stronghold',
      creatorId: data.creatorId,
      creatorName: data.creatorName,
      blocks: data.blocks || [],
      plays: 0,
      clears: 0,
      attempts: 0,
      ratings: [],
      avgRating: 0,
      avgDifficulty: 0,
      createdAt: new Date().toISOString()
    };
    local.unshift(doc);
    saveLocalLevels(local);
    return doc;
  },

  async save(levelDoc) {
    if (this.isDbReady() && typeof levelDoc.save === 'function') {
      await levelDoc.save();
      return levelDoc.toObject();
    }
    const local = loadLocalLevels();
    const idx = local.findIndex(l => String(l._id) === String(levelDoc._id));
    if (idx !== -1) {
      local[idx] = { ...local[idx], ...levelDoc };
    } else {
      local.unshift(levelDoc);
    }
    saveLocalLevels(local);
    return levelDoc;
  }
};

// Compute dynamic community tags for each custom level (Best Rated, Hardest, Most Played, TNT Chaos, Easy Win, New)
function decorateLevelsWithTags(levels) {
  if (!Array.isArray(levels) || levels.length === 0) return [];

  // Identify top leaders across the community pool
  let bestRatedId = null;
  let bestRatingScore = -1;

  let hardestId = null;
  let highestDifficultyScore = -1;

  let mostPlayedId = null;
  let maxPlays = 0;

  levels.forEach(lvl => {
    const id = String(lvl._id);
    const ratingsCount = Array.isArray(lvl.ratings) ? lvl.ratings.length : 0;
    const avgR = Number(lvl.avgRating || 0);
    const avgD = Number(lvl.avgDifficulty || 0);
    const plays = Number(lvl.plays || 0);
    const attempts = Number(lvl.attempts || 0);
    const clears = Number(lvl.clears || 0);
    const failRate = attempts > 0 ? (1 - clears / attempts) : 0;

    // Best rated candidate (must have at least 1 rating and avg >= 4.0)
    if (ratingsCount > 0 && avgR >= 4.0) {
      const weighted = avgR + Math.min(0.5, ratingsCount * 0.08);
      if (weighted > bestRatingScore) {
        bestRatingScore = weighted;
        bestRatedId = id;
      }
    }

    // Hardest candidate (combines difficulty vote + low clear rate)
    const diffMetric = (avgD > 0 ? avgD : 2.5) + failRate * 2.5;
    if ((ratingsCount > 0 || attempts >= 2) && diffMetric > highestDifficultyScore && (avgD >= 3.8 || failRate >= 0.5)) {
      highestDifficultyScore = diffMetric;
      hardestId = id;
    }

    if (plays > maxPlays && plays >= 3) {
      maxPlays = plays;
      mostPlayedId = id;
    }
  });

  return levels.map(lvl => {
    const id = String(lvl._id);
    const tags = [];
    const blocks = Array.isArray(lvl.blocks) ? lvl.blocks : [];
    const tntCount = blocks.filter(b => b.type === 'tnt').length;
    const ratingsCount = Array.isArray(lvl.ratings) ? lvl.ratings.length : 0;
    const avgR = Number(lvl.avgRating || 0);
    const avgD = Number(lvl.avgDifficulty || 0);
    const attempts = Number(lvl.attempts || 0);
    const clears = Number(lvl.clears || 0);
    const clearRate = attempts > 0 ? Math.round((clears / attempts) * 100) : 100;

    if (id === bestRatedId) {
      tags.push({ label: '🏆 BEST RATED', type: 'best-rated', key: 'best' });
    } else if (ratingsCount > 0 && avgR >= 4.5) {
      tags.push({ label: '⭐ TOP RATED', type: 'best-rated', key: 'best' });
    }

    if (id === hardestId) {
      tags.push({ label: '💀 HARDEST', type: 'hardest', key: 'hardest' });
    } else if (avgD >= 4.0 || (attempts >= 3 && clearRate <= 40)) {
      tags.push({ label: '🔥 HARD', type: 'hardest', key: 'hardest' });
    }

    if (id === mostPlayedId) {
      tags.push({ label: '🎮 MOST PLAYED', type: 'popular', key: 'popular' });
    }

    if (tntCount >= 3) {
      tags.push({ label: '🧨 TNT CHAOS', type: 'tnt', key: 'tnt' });
    }

    if (ratingsCount === 0 && Number(lvl.plays || 0) < 5) {
      tags.push({ label: '✨ NEW', type: 'new', key: 'new' });
    } else if (avgD > 0 && avgD <= 2.0) {
      tags.push({ label: '🎯 FUN & EASY', type: 'easy', key: 'easy' });
    }

    return {
      ...lvl,
      id,
      tntCount,
      blockCount: blocks.length,
      ratingsCount,
      clearRate,
      tags
    };
  });
}

// 1. Level Builder Studio (Protected)
app.get('/builder', isLoggedIn, (req, res) => {
  res.render("builder", { user: res.locals.user });
});

// 2. Deploy Custom Level Action (Publishes to Community Levels & launches playable mission)
app.post('/deploy-level', isLoggedIn, async (req, res) => {
  try {
    const { blocks, title } = req.body;
    const cleanBlocks = Array.isArray(blocks) ? blocks : [];
    const cleanTitle = ((title || '').trim() || `${req.user.username}'s Stronghold`).slice(0, 36);

    const savedLevel = await CustomLevelStore.create({
      title: cleanTitle,
      creatorId: String(req.user._id || req.user.id),
      creatorName: req.user.username,
      blocks: cleanBlocks
    });

    req.session.customLevel = {
      id: String(savedLevel._id),
      title: savedLevel.title,
      creatorName: savedLevel.creatorName,
      blocks: cleanBlocks,
      createdAt: new Date()
    };

    res.json({
      success: true,
      levelId: String(savedLevel._id),
      redirect: `/custom-game/${savedLevel._id}`
    });
  } catch (err) {
    console.error("Deploy Level Error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 3. Community Levels Arena Browser (Protected)
app.get('/community-levels', isLoggedIn, async (req, res) => {
  try {
    const rawLevels = await CustomLevelStore.listAll();
    const decorated = decorateLevelsWithTags(rawLevels);
    const filter = req.query.filter || 'all';

    let filtered = [...decorated];
    if (filter === 'best') {
      filtered.sort((a, b) => (b.avgRating || 0) - (a.avgRating || 0) || (b.ratingsCount - a.ratingsCount));
    } else if (filter === 'hardest') {
      filtered.sort((a, b) => (b.avgDifficulty || 0) - (a.avgDifficulty || 0) || (a.clearRate - b.clearRate));
    } else if (filter === 'popular') {
      filtered.sort((a, b) => (b.plays || 0) - (a.plays || 0));
    } else if (filter === 'tnt') {
      filtered = filtered.filter(l => l.tntCount > 0).sort((a, b) => b.tntCount - a.tntCount);
    }

    res.render("community_levels", {
      user: res.locals.user,
      levels: filtered,
      activeFilter: filter
    });
  } catch (err) {
    console.error("Community Levels Error:", err);
    res.redirect('/levels');
  }
});

// 4. Playable Custom Level Route by ID (or current session fallback)
app.get(['/custom-game', '/custom-game/:id'], isLoggedIn, async (req, res) => {
  try {
    let levelData = null;
    if (req.params.id) {
      const found = await CustomLevelStore.findById(req.params.id);
      if (found) {
        found.plays = (found.plays || 0) + 1;
        await CustomLevelStore.save(found);
        levelData = {
          id: String(found._id),
          title: found.title,
          creatorName: found.creatorName,
          avgRating: found.avgRating || 0,
          avgDifficulty: found.avgDifficulty || 0,
          blocks: found.blocks || []
        };
      }
    }

    if (!levelData) {
      const fallback = req.session.customLevel || { blocks: [], title: "CUSTOM LEVEL", creatorName: req.user.username };
      levelData = {
        id: fallback.id || "",
        title: fallback.title || "CUSTOM LEVEL",
        creatorName: fallback.creatorName || req.user.username,
        avgRating: 0,
        avgDifficulty: 0,
        blocks: fallback.blocks || []
      };
    }

    res.render("custom_game", {
      user: res.locals.user,
      levelId: levelData.id,
      levelName: levelData.title,
      creatorName: levelData.creatorName,
      customBlocks: levelData.blocks
    });
  } catch (err) {
    console.error("Custom Game Load Error:", err);
    res.redirect('/community-levels');
  }
});

// 5. Record attempt/clear & submit rating for a community custom level
app.post('/rate-custom-level', isLoggedIn, async (req, res) => {
  try {
    const { levelId, stars, difficulty, cleared } = req.body;
    if (!levelId) {
      return res.status(400).json({ success: false, error: 'Missing levelId' });
    }

    const levelDoc = await CustomLevelStore.findById(levelId);
    if (!levelDoc) {
      return res.status(404).json({ success: false, error: 'Level not found' });
    }

    levelDoc.attempts = (levelDoc.attempts || 0) + 1;
    if (cleared) {
      levelDoc.clears = (levelDoc.clears || 0) + 1;
    }

    const numStars = Number(stars);
    const numDiff = Number(difficulty) || 3;

    if (numStars >= 1 && numStars <= 5) {
      if (!Array.isArray(levelDoc.ratings)) levelDoc.ratings = [];
      const userId = String(req.user._id || req.user.id);
      const existingIdx = levelDoc.ratings.findIndex(r => String(r.userId) === userId);
      const ratingEntry = {
        userId,
        username: req.user.username,
        stars: numStars,
        difficulty: Math.min(5, Math.max(1, numDiff)),
        date: new Date()
      };

      if (existingIdx !== -1) {
        levelDoc.ratings[existingIdx] = ratingEntry;
      } else {
        levelDoc.ratings.push(ratingEntry);
      }

      const totalStars = levelDoc.ratings.reduce((acc, r) => acc + Number(r.stars || 0), 0);
      const totalDiff = levelDoc.ratings.reduce((acc, r) => acc + Number(r.difficulty || 3), 0);
      levelDoc.avgRating = Number((totalStars / levelDoc.ratings.length).toFixed(1));
      levelDoc.avgDifficulty = Number((totalDiff / levelDoc.ratings.length).toFixed(1));
    }

    await CustomLevelStore.save(levelDoc);

    res.json({
      success: true,
      avgRating: levelDoc.avgRating,
      avgDifficulty: levelDoc.avgDifficulty,
      ratingsCount: (levelDoc.ratings || []).length
    });
  } catch (err) {
    console.error("Rate Level Error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// --- AUTH & PROFILE ROUTES ---

// User Login Page (Frontend view)
app.get(['/login', '/auth'], (req, res) => {
  if (req.isAuthenticated && req.isAuthenticated() && !req.query.force) {
    return res.redirect("/levels");
  }
  const mode = req.query.mode === 'register' ? 'register' : 'login';
  res.render("login", { mode, formData: {} });
});

// User Register Page shortcut
app.get('/register', (req, res) => {
  if (req.isAuthenticated && req.isAuthenticated()) {
    return res.redirect("/levels");
  }
  res.render("login", { mode: 'register', formData: {} });
});

// [BACKEND] Login Action with Passport Local Strategy
app.post('/login', (req, res, next) => {
  // Support forms sending identifier as 'username' or 'email'
  if (!req.body.username && req.body.email) {
    req.body.username = req.body.email;
  }

  const submittedUsername = (req.body.username || '').trim();

  passport.authenticate('local', (err, user, info) => {
    if (err) {
      console.error("Login Error:", err);
      return res.status(500).render('login', {
        mode: 'login',
        formData: { username: submittedUsername },
        error_msg: ['An error occurred during login. Please try again.']
      });
    }
    if (!user) {
      return res.status(401).render('login', {
        mode: 'login',
        formData: { username: submittedUsername },
        error_msg: [info && info.message ? info.message : 'Invalid username/email or password.']
      });
    }
    req.logIn(user, (loginErr) => {
      if (loginErr) {
        console.error("Session Error:", loginErr);
        return res.status(500).render('login', {
          mode: 'login',
          formData: { username: submittedUsername },
          error_msg: ['Could not establish login session.']
        });
      }
      req.flash('success_msg', `Welcome back, ${user.username}!`);
      return req.session.save(() => {
        res.redirect('/levels');
      });
    });
  })(req, res, next);
});

// [BACKEND] Register Action with Passport
app.post('/register', async (req, res, next) => {
  const { username, email, password } = req.body;
  const cleanUsername = (username || '').trim();
  const cleanEmail = (email || '').toLowerCase().trim();
  const formData = { username: cleanUsername, email: cleanEmail };

  try {
    if (!cleanUsername || !cleanEmail || !password) {
      return res.status(400).render('login', {
        mode: 'register',
        formData,
        error_msg: ['Please fill in all fields.']
      });
    }

    if (cleanUsername.length < 3 || cleanUsername.length > 24) {
      return res.status(400).render('login', {
        mode: 'register',
        formData,
        error_msg: ['Username must be between 3 and 24 characters.']
      });
    }

    // 1. Validate email format
    if (!validator.isEmail(cleanEmail)) {
      return res.status(400).render('login', {
        mode: 'register',
        formData,
        error_msg: ['Please enter a valid email address.']
      });
    }

    // 2. Validate password length
    if (password.length < 6) {
      return res.status(400).render('login', {
        mode: 'register',
        formData,
        error_msg: ['Password must be at least 6 characters long.']
      });
    }

    // 3. Check for existing username or email (case-insensitive)
    const existingUser = await UserStore.findExisting(cleanUsername, cleanEmail);

    if (existingUser) {
      const msg = (existingUser.email && existingUser.email.toLowerCase() === cleanEmail)
        ? 'Email is already registered. Please log in.'
        : 'Username is already taken. Please choose another.';
      return res.status(409).render('login', {
        mode: 'register',
        formData,
        error_msg: [msg]
      });
    }

    // 4. Hash password and save new User
    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = await UserStore.create({
      username: cleanUsername,
      email: cleanEmail,
      password: hashedPassword,
      isVerified: true
    });

    console.log(`User created: ${cleanUsername} (${cleanEmail})`);

    // 5. Automatically log the user in
    req.logIn(newUser, (err) => {
      if (err) {
        req.flash('success_msg', 'Registration successful! Please log in.');
        return res.redirect('/login');
      }
      req.flash('success_msg', `Welcome to FlingCraft, ${newUser.username}!`);
      return req.session.save(() => {
        res.redirect('/levels');
      });
    });

  } catch (err) {
    console.error("Register Error:", err);
    if (err && err.code === 11000) {
      return res.status(409).render('login', {
        mode: 'register',
        formData,
        error_msg: ['Username or email is already registered.']
      });
    }
    return res.status(500).render('login', {
      mode: 'register',
      formData,
      error_msg: ['Registration failed: ' + (err.message || 'Server error')]
    });
  }
});

// --- GOOGLE AUTH ROUTES ---

// 1. Kick off Google login
app.get('/auth/google', (req, res, next) => {
  if (!isGoogleConfigured()) {
    req.flash('error_msg', 'Google Sign-In is not configured on this server. Please use username and password.');
    return res.redirect('/login');
  }
  passport.authenticate('google', { scope: ['profile', 'email'] })(req, res, next);
});

// 2. Google OAuth callback
app.get('/auth/google/callback', (req, res, next) => {
  if (!isGoogleConfigured()) {
    req.flash('error_msg', 'Google Sign-In is not configured.');
    return res.redirect('/login');
  }
  passport.authenticate('google', {
    failureRedirect: '/login',
    failureFlash: 'Google authentication failed.'
  })(req, res, next);
}, (req, res) => {
  req.flash('success_msg', `Welcome back, ${req.user.username}!`);
  req.session.save(() => {
    res.redirect('/levels');
  });
});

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
      res.clearCookie('connect.sid');
      res.redirect("/login");
    });
  });
});

// Update High Score & Level Progress Route (Protected)
app.post('/update-score', isLoggedIn, async (req, res) => {
  try {
    const { score, level, passed } = req.body;
    const userId = req.user._id || req.user.id;

    const user = await UserStore.findById(userId);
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
      if (numericScore > (user.highScore || 0)) {
        user.highScore = numericScore;
        updated = true;
      }
    }

    // 3. Update Levels Completed ONLY when the player passed the score challenge
    const didPass = passed === undefined ? true : Boolean(passed);
    if (didPass && level && Number(level) > (user.levelsCompleted || 0)) {
      user.levelsCompleted = Number(level);
      updated = true;
    }

    // 4. Record the match in history
    if (score !== undefined) {
      const numericScore = Number(score);
      if (!Array.isArray(user.matchHistory)) user.matchHistory = [];
      user.matchHistory.unshift({
        score: numericScore,
        level: Number(level) || 1,
        date: new Date()
      });
      if (user.matchHistory.length > 10) user.matchHistory.pop();
      updated = true;
    }

    if (updated) {
      await UserStore.save(user);
      console.log(`--- MATCH RECORDED for ${user.username} ---`);
    }

    res.json({
      success: true,
      id: user._id || user.id,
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