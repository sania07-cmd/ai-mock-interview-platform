const express = require('express');
const Interview = require('../models/Interview');
const authenticateToken = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/save-interview', authenticateToken, async (req, res) => {
  try {
    console.log('save-interview payload:', JSON.stringify(req.body || {}));
    const {
      role,
      mode,
      difficulty,
      question,
      answer,
      score,
      feedback,
    } = req.body || {};

    if (!req.user?.userId || !role) {
      return res.status(400).json({ error: 'Authenticated user and role are required' });
    }

    console.log('save-interview model ready:', !!Interview);

    await Interview.create({
      userId: req.user.userId,
      role,
      mode: mode === 'behavioral' ? 'behavioral' : 'technical',
      difficulty: difficulty || '',
      question: question || '',
      answer: answer || '',
      score: typeof score === 'number' ? score : Number(score) || 0,
      feedback: feedback || {},
    });

    console.log('Interview saved');
    return res.json({ success: true });
  } catch (error) {
    console.error('Error saving interview:', error && error.stack ? error.stack : error);
    return res.status(500).json({ error: error && error.message ? error.message : 'Failed to save interview' });
  }
});

router.get('/history/:userId', authenticateToken, async (req, res) => {
  try {
    const { userId } = req.params;
    if (!req.user?.userId || req.user.userId !== userId) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const history = await Interview.find({ userId }).sort({ createdAt: -1 });

    console.log('Fetched interview history');
    return res.json(history);
  } catch (error) {
    console.error('Error fetching interview history:', error && error.stack ? error.stack : error);
    return res.status(500).json({ error: error && error.message ? error.message : 'Failed to fetch interview history' });
  }
});

module.exports = router;
