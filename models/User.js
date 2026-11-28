// models/User.js
// This file is the "Blueprint" for our database.
// It tells MongoDB exactly what data each player should have.

const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
    username: {
        type: String,
        required: true,
        unique: true, // No two players can have the same name!
        trim: true
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    password: {
        type: String,
        required: false // Optional for Google Users
    },
    googleId: {
        type: String, // Unique ID from Google
        required: false
    },
    highScore: {
        type: Number,
        default: 0 // New players start with 0
    },
    levelsCompleted: {
        type: Number,
        default: 0
    },
    matchHistory: [
        {
            score: Number,
            level: Number,
            date: { type: Date, default: Date.now }
        }
    ],
    isVerified: {
        type: Boolean,
        default: true
    },
    verificationToken: {
        type: String,
        required: false
    },
    createdAt: {
        type: Date,
        default: Date.now // Just to know when they joined
    },
    latestScore: {
        type: Number,
        default: 0
    }
});

// We turn this Blueprint into a "Model" that we can use in app.js
module.exports = mongoose.model('User', userSchema);
