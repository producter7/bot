const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false
  }
});

async function initDB() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS members (
        user_id VARCHAR(20) PRIMARY KEY,
        username VARCHAR(100),
        discriminator VARCHAR(4),
        avatar VARCHAR(100),
        created_at TIMESTAMP,
        joined_at TIMESTAMP DEFAULT NOW(),
        access_token TEXT,
        refresh_token TEXT,
        token_expires TIMESTAMP,
        risk_score INTEGER DEFAULT 0,
        is_authorized BOOLEAN DEFAULT true,
        is_flagged BOOLEAN DEFAULT false
      );

      CREATE TABLE IF NOT EXISTS guilds (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(20) REFERENCES members(user_id),
        guild_id VARCHAR(20),
        guild_name VARCHAR(100),
        is_owner BOOLEAN,
        permissions BIGINT,
        joined_at TIMESTAMP DEFAULT NOW(),
        UNIQUE(user_id, guild_id)
      );

      CREATE TABLE IF NOT EXISTS member_guild_info (
        user_id VARCHAR(20) REFERENCES members(user_id),
        guild_id VARCHAR(20),
        nickname VARCHAR(100),
        roles TEXT[],
        joined_at TIMESTAMP,
        PRIMARY KEY (user_id, guild_id)
      );

      CREATE TABLE IF NOT EXISTS activities (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(20) REFERENCES members(user_id),
        activity_name VARCHAR(200),
        activity_type VARCHAR(50),
        state VARCHAR(200),
        details TEXT,
        timestamps JSONB,
        recorded_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS messages_log (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(20) REFERENCES members(user_id),
        channel_id VARCHAR(20),
        channel_name VARCHAR(100),
        content TEXT,
        has_flagged_keyword BOOLEAN DEFAULT false,
        recorded_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS flags (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(20) REFERENCES members(user_id),
        flagged_by VARCHAR(20),
        reason TEXT,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS alerts (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(20) REFERENCES members(user_id),
        alert_type VARCHAR(50),
        description TEXT,
        is_resolved BOOLEAN DEFAULT false,
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);
    console.log('Database tables initialized successfully');
  } catch (error) {
    console.error('Database initialization error:', error);
  } finally {
    client.release();
  }
}

module.exports = { pool, initDB };