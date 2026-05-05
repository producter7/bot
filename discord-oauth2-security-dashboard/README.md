# Discord Security Dashboard

A comprehensive security monitoring system for Discord servers using OAuth2.

## Features

- **OAuth2 Authentication**: Secure login with Discord
- **Member Monitoring**: Track all server members
- **Risk Scoring**: Automatic risk assessment (0-100)
- **Activity Tracking**: Monitor game and app usage
- **Message Auditing**: Log and flag suspicious messages
- **Admin Dashboard**: Full React-based management interface
- **Discord Bot Commands**: Manage security via slash commands

## Prerequisites

- Node.js 18+
- PostgreSQL 14+
- Discord Application with Bot and OAuth2 configured

## Setup

### 1. Discord Application Setup

1. Go to [Discord Developer Portal](https://discord.com/developers/applications)
2. Create a new application
3. Go to OAuth2 section
4. Add redirect URL: `https://your-domain.com/auth/callback`
5. Select scopes: `identify`, `guilds`, `guilds.members.read`, `guilds.join`, `activities.read`, `messages.read`
6. Copy Client ID and Client Secret
7. Go to Bot section, create a bot, copy bot token
8. Enable intents: Server Members, Message Content, Presence

### 2. Environment Setup

Copy `.env.example` to `.env` in each directory and fill in:

```env
# Backend
DISCORD_CLIENT_ID=your_client_id
DISCORD_CLIENT_SECRET=your_client_secret
DISCORD_BOT_TOKEN=your_bot_token
DISCORD_REDIRECT_URI=http://localhost:3001/auth/callback
DISCORD_GUILD_ID=your_main_server_id
DATABASE_URL=postgresql://user:password@localhost:5432/discord_security
SESSION_SECRET=random_secret_string
FRONTEND_URL=http://localhost:3000
PORT=3001

# Bot
DISCORD_BOT_TOKEN=your_bot_token
DISCORD_CLIENT_ID=your_client_id
DISCORD_GUILD_ID=your_main_server_id
DATABASE_URL=postgresql://user:password@localhost:5432/discord_security
OAUTH_LINK=http://localhost:3001/auth/login