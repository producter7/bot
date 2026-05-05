const express = require('express');
const router = express.Router();
const { pool } = require('../database');

// Middleware to check authentication
const isAuthenticated = (req, res, next) => {
  if (req.session.userId) {
    next();
  } else {
    res.status(401).json({ error: 'Not authenticated' });
  }
};

// Get all members for dashboard
router.get('/members', isAuthenticated, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT m.*, 
             mgi.nickname, mgi.roles, mgi.joined_at as guild_joined_at,
             (SELECT activity_name FROM activities WHERE user_id = m.user_id ORDER BY recorded_at DESC LIMIT 1) as last_activity
      FROM members m
      LEFT JOIN member_guild_info mgi ON m.user_id = mgi.user_id AND mgi.guild_id = $1
      ORDER BY m.joined_at DESC
    `, [process.env.DISCORD_GUILD_ID]);
    
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get member details
router.get('/members/:userId', isAuthenticated, async (req, res) => {
  try {
    const member = await pool.query('SELECT * FROM members WHERE user_id = $1', [req.params.userId]);
    const guilds = await pool.query('SELECT * FROM guilds WHERE user_id = $1', [req.params.userId]);
    const activities = await pool.query('SELECT * FROM activities WHERE user_id = $1 ORDER BY recorded_at DESC LIMIT 20', [req.params.userId]);
    const messages = await pool.query('SELECT * FROM messages_log WHERE user_id = $1 ORDER BY recorded_at DESC LIMIT 50', [req.params.userId]);
    const flags = await pool.query('SELECT * FROM flags WHERE user_id = $1 ORDER BY created_at DESC', [req.params.userId]);
    
    res.json({
      profile: member.rows[0],
      guilds: guilds.rows,
      activities: activities.rows,
      messages: messages.rows,
      flags: flags.rows
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Flag a member
router.post('/members/:userId/flag', isAuthenticated, async (req, res) => {
  try {
    const { reason } = req.body;
    await pool.query(
      'INSERT INTO flags (user_id, flagged_by, reason) VALUES ($1, $2, $3)',
      [req.params.userId, req.session.userId, reason]
    );
    await pool.query('UPDATE members SET is_flagged = true WHERE user_id = $1', [req.params.userId]);
    
    // Create alert
    await pool.query(
      'INSERT INTO alerts (user_id, alert_type, description) VALUES ($1, $2, $3)',
      [req.params.userId, 'manual_flag', `Manually flagged: ${reason}`]
    );
    
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get risk score
router.get('/members/:userId/risk', isAuthenticated, async (req, res) => {
  try {
    const result = await pool.query('SELECT risk_score FROM members WHERE user_id = $1', [req.params.userId]);
    res.json({ risk_score: result.rows[0]?.risk_score || 0 });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Dashboard stats
router.get('/stats', isAuthenticated, async (req, res) => {
  try {
    const totalMembers = await pool.query('SELECT COUNT(*) FROM members');
    const authorized = await pool.query('SELECT COUNT(*) FROM members WHERE is_authorized = true');
    const flagged = await pool.query('SELECT COUNT(*) FROM members WHERE is_flagged = true');
    const avgRisk = await pool.query('SELECT AVG(risk_score) as avg_risk FROM members');
    
    res.json({
      total_members: parseInt(totalMembers.rows[0].count),
      authorized: parseInt(authorized.rows[0].count),
      pending: parseInt(totalMembers.rows[0].count) - parseInt(authorized.rows[0].count),
      flagged: parseInt(flagged.rows[0].count),
      avg_risk_score: Math.round(parseFloat(avgRisk.rows[0].avg_risk) || 0)
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get alerts
router.get('/alerts', isAuthenticated, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT a.*, m.username 
      FROM alerts a 
      JOIN members m ON a.user_id = m.user_id 
      WHERE a.is_resolved = false 
      ORDER BY a.created_at DESC
    `);
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Resolve alert
router.post('/alerts/:id/resolve', isAuthenticated, async (req, res) => {
  try {
    await pool.query('UPDATE alerts SET is_resolved = true WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;