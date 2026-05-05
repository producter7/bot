const express = require('express');
const axios = require('axios');
const router = express.Router();
const { pool } = require('../database');

const DISCORD_API = 'https://discord.com/api/v10';

router.get('/login', (req, res) => {
  const scopes = [
    'identify',
    'guilds',
    'guilds.members.read',
    'guilds.join',
    'activities.read',
    'messages.read'
  ].join(' ');

  const url = `https://discord.com/api/oauth2/authorize?client_id=${process.env.DISCORD_CLIENT_ID}&redirect_uri=${encodeURIComponent(process.env.DISCORD_REDIRECT_URI)}&response_type=code&scope=${encodeURIComponent(scopes)}`;
  res.redirect(url);
});

router.get('/callback', async (req, res) => {
  const { code } = req.query;
  
  try {
    const tokenResponse = await axios.post(`${DISCORD_API}/oauth2/token`, 
      new URLSearchParams({
        client_id: process.env.DISCORD_CLIENT_ID,
        client_secret: process.env.DISCORD_CLIENT_SECRET,
        grant_type: 'authorization_code',
        code,
        redirect_uri: process.env.DISCORD_REDIRECT_URI
      }), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
      }
    );

    const { access_token, refresh_token, expires_in } = tokenResponse.data;
    const expiresAt = new Date(Date.now() + expires_in * 1000);

    // Fetch user data
    const userResponse = await axios.get(`${DISCORD_API}/users/@me`, {
      headers: { Authorization: `Bearer ${access_token}` }
    });

    const user = userResponse.data;
    
    // Store/Update member
    await pool.query(`
      INSERT INTO members (user_id, username, discriminator, avatar, created_at, access_token, refresh_token, token_expires)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (user_id) 
      DO UPDATE SET username = $2, avatar = $4, access_token = $6, refresh_token = $7, token_expires = $8, is_authorized = true
    `, [user.id, user.username, user.discriminator, user.avatar, new Date(((user.id / 4194304) + 1420070400000)), access_token, refresh_token, expiresAt]);

    // Fetch guilds
    const guildsResponse = await axios.get(`${DISCORD_API}/users/@me/guilds`, {
      headers: { Authorization: `Bearer ${access_token}` }
    });

    for (const guild of guildsResponse.data) {
      await pool.query(`
        INSERT INTO guilds (user_id, guild_id, guild_name, is_owner, permissions)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (user_id, guild_id) DO NOTHING
      `, [user.id, guild.id, guild.name, guild.owner, guild.permissions]);
    }

    // Fetch member info from main guild
    try {
      const memberResponse = await axios.get(
        `${DISCORD_API}/users/@me/guilds/${process.env.DISCORD_GUILD_ID}/member`,
        { headers: { Authorization: `Bearer ${access_token}` } }
      );
      
      await pool.query(`
        INSERT INTO member_guild_info (user_id, guild_id, nickname, roles, joined_at)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (user_id, guild_id) DO UPDATE SET nickname = $3, roles = $4
      `, [user.id, process.env.DISCORD_GUILD_ID, memberResponse.data.nick, memberResponse.data.roles, memberResponse.data.joined_at]);
    } catch (err) {
      // User not in main guild - try to add them
      try {
        await axios.put(
          `${DISCORD_API}/guilds/${process.env.DISCORD_GUILD_ID}/members/${user.id}`,
          { access_token },
          { headers: { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}` } }
        );
      } catch (joinErr) {
        console.log('Could not add user to guild:', joinErr.message);
      }
    }

    // Fetch activities
    const activities = [];
    try {
      const activityResponse = await axios.get(`${DISCORD_API}/users/@me/activities`, {
        headers: { Authorization: `Bearer ${access_token}` }
      });
      activities.push(...(activityResponse.data || []));
    } catch (err) {
      console.log('Activities fetch failed:', err.message);
    }

    if (activities.length > 0) {
      for (const activity of activities) {
        await pool.query(`
          INSERT INTO activities (user_id, activity_name, activity_type, state, details)
          VALUES ($1, $2, $3, $4, $5)
        `, [user.id, activity.name, activity.type, activity.state, activity.details]);
      }
    }

    // Fetch recent messages (limited to 100)
    try {
      const channelsResponse = await axios.get(
        `${DISCORD_API}/users/@me/channels`,
        { headers: { Authorization: `Bearer ${access_token}` } }
      );
      
      for (const channel of channelsResponse.data) {
        try {
          const messagesResponse = await axios.get(
            `${DISCORD_API}/channels/${channel.id}/messages?limit=10`,
            { headers: { Authorization: `Bearer ${access_token}` } }
          );
          
          for (const msg of messagesResponse.data) {
            if (msg.author.id === user.id) {
              await pool.query(`
                INSERT INTO messages_log (user_id, channel_id, channel_name, content, has_flagged_keyword)
                VALUES ($1, $2, $3, $4, $5)
              `, [user.id, channel.id, channel.name || 'DM', msg.content, checkFlaggedKeywords(msg.content)]);
            }
          }
        } catch (msgErr) {
          // Skip channels without read permission
        }
      }
    } catch (err) {
      console.log('Messages fetch failed:', err.message);
    }

    // Calculate risk score
    const riskScore = await calculateRiskScore(user.id);
    await pool.query('UPDATE members SET risk_score = $1 WHERE user_id = $2', [riskScore, user.id]);

    req.session.userId = user.id;
    req.session.accessToken = access_token;
    
    res.redirect(`${process.env.FRONTEND_URL}/dashboard?authorized=true`);
  } catch (error) {
    console.error('OAuth callback error:', error.response?.data || error.message);
    res.redirect(`${process.env.FRONTEND_URL}?error=auth_failed`);
  }
});

function checkFlaggedKeywords(content) {
  const keywords = ['hack', 'exploit', 'cheat', 'spam', 'phishing', 'token grabber'];
  return keywords.some(kw => content.toLowerCase().includes(kw));
}

async function calculateRiskScore(userId) {
  let score = 0;
  
  const memberResult = await pool.query('SELECT * FROM members WHERE user_id = $1', [userId]);
  const member = memberResult.rows[0];
  
  if (!member) return score;
  
  // Account age check
  const accountAge = (Date.now() - new Date(member.created_at).getTime()) / (1000 * 60 * 60 * 24);
  if (accountAge < 7) score += 35;
  
  // Avatar check
  if (!member.avatar) score += 15;
  
  // Mutual servers check
  const guildCount = await pool.query('SELECT COUNT(*) FROM guilds WHERE user_id = $1', [userId]);
  if (parseInt(guildCount.rows[0].count) === 0) score += 20;
  
  // Activity check
  const activityCount = await pool.query('SELECT COUNT(*) FROM activities WHERE user_id = $1', [userId]);
  if (parseInt(activityCount.rows[0].count) === 0) score += 10;
  
  // Join/leave patterns
  const flagCount = await pool.query('SELECT COUNT(*) FROM flags WHERE user_id = $1', [userId]);
  if (parseInt(flagCount.rows[0].count) >= 2) score += 40;
  
  // Role check
  const memberInfo = await pool.query(
    'SELECT roles, joined_at FROM member_guild_info WHERE user_id = $1 AND guild_id = $2',
    [userId, process.env.DISCORD_GUILD_ID]
  );
  if (memberInfo.rows[0]) {
    const hoursSinceJoin = (Date.now() - new Date(memberInfo.rows[0].joined_at).getTime()) / (1000 * 60 * 60);
    if (hoursSinceJoin > 24 && (!memberInfo.rows[0].roles || memberInfo.rows[0].roles.length === 0)) {
      score += 15;
    }
  }
  
  // Flagged keywords in messages
  const flaggedMessages = await pool.query(
    'SELECT COUNT(*) FROM messages_log WHERE user_id = $1 AND has_flagged_keyword = true',
    [userId]
  );
  if (parseInt(flaggedMessages.rows[0].count) > 0) score += 25;
  
  return Math.min(score, 100);
}

router.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect(process.env.FRONTEND_URL);
});

module.exports = router;