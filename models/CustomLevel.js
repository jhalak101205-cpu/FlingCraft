// models/CustomLevel.js
// Mongoose schema for user-created and deployed community levels with ratings and play stats.

const mongoose = require('mongoose');

const customLevelSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true,
        trim: true,
        default: 'Untitled Stronghold'
    },
    creatorId: {
        type: String,
        required: true
    },
    creatorName: {
        type: String,
        required: true,
        trim: true
    },
    blocks: {
        type: Array,
        required: true,
        default: []
    },
    plays: {
        type: Number,
        default: 0
    },
    clears: {
        type: Number,
        default: 0
    },
    attempts: {
        type: Number,
        default: 0
    },
    ratings: [
        {
            userId: String,
            username: String,
            stars: { type: Number, min: 1, max: 5 },
            difficulty: { type: Number, min: 1, max: 5, default: 3 },
            date: { type: Date, default: Date.now }
        }
    ],
    avgRating: {
        type: Number,
        default: 0
    },
    avgDifficulty: {
        type: Number,
        default: 0
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

module.exports = mongoose.model('CustomLevel', customLevelSchema);
