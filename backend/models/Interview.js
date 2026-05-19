const mongoose = require('mongoose');

const interviewSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    role: {
      type: String,
      required: true,
    },
    mode: {
      type: String,
      enum: ['technical', 'behavioral'],
      default: 'technical',
    },
    difficulty: {
      type: String,
      default: '',
    },
    question: {
      type: String,
      default: '',
    },
    answer: {
      type: String,
      default: '',
    },
    score: {
      type: Number,
      default: 0,
    },
    feedback: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

module.exports = mongoose.model('Interview', interviewSchema);
