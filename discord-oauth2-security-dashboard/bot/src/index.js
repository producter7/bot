const { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, PermissionFlagsBits } = require('discord.js');
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false }
});

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildPresences
  ]
});

// Register slash commands
const commands = [
  new SlashCommandBuilder()
    .setName('verify')
    .setDescription('Get the authorization link to verify your account'),
  
  new SlashCommandBuilder()
    .setName('profile')
    .setDescription('View a member\'s security profile')
    .addUserOption(option => 
      option.setName('user')
        .setDescription('The user to check')
        .setRequired(true)),
  
  new SlashCommandBuilder()
    .setName('flag')
    .setDescription('Manually flag a member')
    .addUserOption(option => 
      option.setName('user')
        .setDescription('The user to flag')
        .setRequired(true))
    .addStringOption(option =>
      option.setName('reason')
        .setDescription('Reason for flagging')
        .setRequired(true)),
  
  new SlashCommandBuilder()
    .setName('risk')
    .setDescription('View a member\'s risk score breakdown')
    .addUserOption(option => 
      option.setName('user')
        .setDescription('The user to check')
        .setRequired(true)),
  
  new SlashCommandBuilder()
    .setName('revoke')
    .setDescription('Revoke a member\'s authorization')
    .addUserOption(option => 
      option.setName('user')
        .setDescription('The user to revoke')
        .setRequired(true))
];

const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_BOT_TOKEN);

client.once('ready', async () => {
  console.log(`Bot logged in as ${client.user.tag}`);
  
  try {
    console.log('Registering slash commands...');
    await rest.put(
      Routes.applicationGuildCommands(process.env.DISCORD_CLIENT_ID, process.env.DISCORD_GUILD_ID),
      { body: commands }
    );
    
    // Set permissions for admin commands
    const registeredCommands = await client.guilds.cache.get(process.env.DISCORD_GUILD_ID)?.commands.fetch();
    
    if (registeredCommands) {
      const adminCommands = ['profile', 'flag', 'risk', 'revoke'];
      
      for (const [id, command] of registeredCommands) {
        if (adminCommands.includes(command.name)) {
          await command.permissions.add({
            permissions: [
              {
                id: 'Admin', // Replace with your admin role ID
                type: 'ROLE',
                permission: true
              },
              {
                id: 'Moderator', // Replace with your moderator role ID
                type: 'ROLE',
                permission: true
              }
            ]
          });
        }
      }
    }
    
    console.log('Slash commands registered and permissions set');
  } catch (error) {
    console.error('Error registering commands:', error);
  }
});

// Auto-DM new members
client.on('guildMemberAdd', async (member) => {
  try {
    await member.send({
      embeds: [{
        title: '🔒 Security Verification Required',
        description: `Welcome to ${member.guild.name}! Please verify your account to access the server.`,
        fields: [
          { name: 'Verification Link', value: process.env.OAUTH_LINK }
        ],
        color: 0x5865F2
      }]
    });
  } catch (err) {
    console.log(`Could not DM ${member.user.tag}`);
  }
});

// Handle slash commands
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const { commandName } = interaction;

  switch (commandName) {
    case 'verify':
      await interaction.reply({
        content: `🔒 **Verify your account**\nClick here to authorize: ${process.env.OAUTH_LINK}`,
        ephemeral: true
      });
      break;

    case 'profile':
      const profileUser = interaction.options.getUser('user');
      try {
        const result = await pool.query(`
          SELECT m.*, mgi.nickname, mgi.roles, mgi.joined_at as guild_joined_at
          FROM members m
          LEFT JOIN member_guild_info mgi ON m.user_id = mgi.user_id
          WHERE m.user_id = $1
        `, [profileUser.id]);

        if (!result.rows[0]) {
          await interaction.reply({ content: '❌ User not found in database', ephemeral: true });
          return;
        }

        const member = result.rows[0];
        const embed = {
          title: `Security Profile: ${member.username}`,
          fields: [
            { name: 'User ID', value: member.user_id, inline: true },
            { name: 'Account Age', value: `<t:${Math.floor(new Date(member.created_at).getTime() / 1000)}:R>`, inline: true },
            { name: 'Risk Score', value: `${member.risk_score}/100`, inline: true },
            { name: 'Authorized', value: member.is_authorized ? '✅' : '❌', inline: true },
            { name: 'Flagged', value: member.is_flagged ? '⚠️ Yes' : '✅ No', inline: true },
            { name: 'Guild Join Date', value: member.guild_joined_at ? `<t:${Math.floor(new Date(member.guild_joined_at).getTime() / 1000)}:R>` : 'Not in guild', inline: true }
          ],
          color: member.risk_score > 60 ? 0xFF0000 : 0x00FF00,
          thumbnail: { url: profileUser.displayAvatarURL() }
        };

        await interaction.reply({ embeds: [embed] });
      } catch (error) {
        await interaction.reply({ content: 'Error fetching profile', ephemeral: true });
      }
      break;

    case 'flag':
      const flagUser = interaction.options.getUser('user');
      const reason = interaction.options.getString('reason');
      
      await pool.query(
        'INSERT INTO flags (user_id, flagged_by, reason) VALUES ($1, $2, $3)',
        [flagUser.id, interaction.user.id, reason]
      );
      await pool.query('UPDATE members SET is_flagged = true WHERE user_id = $1', [flagUser.id]);
      
      await interaction.reply({ content: `⚠️ Flagged ${flagUser.tag} for: ${reason}` });
      break;

    case 'risk':
      const riskUser = interaction.options.getUser('user');
      const riskResult = await pool.query('SELECT risk_score FROM members WHERE user_id = $1', [riskUser.id]);
      
      await interaction.reply({
        content: `🔍 **Risk Score for ${riskUser.tag}:** ${riskResult.rows[0]?.risk_score || 'N/A'}/100`
      });
      break;

    case 'revoke':
      const revokeUser = interaction.options.getUser('user');
      await pool.query('UPDATE members SET is_authorized = false WHERE user_id = $1', [revokeUser.id]);
      
      await interaction.reply({ content: `🔒 Revoked authorization for ${revokeUser.tag}` });
      break;
  }
});

client.login(process.env.DISCORD_BOT_TOKEN);