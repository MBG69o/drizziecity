import { REST, Routes } from "discord.js";
import { config } from "./config.js";
import { commands } from "./commands.js";

if (!config.discordToken || !config.discordClientId) {
  console.error("Defina DISCORD_TOKEN e DISCORD_CLIENT_ID no arquivo .env");
  process.exit(1);
}
const rest = new REST().setToken(config.discordToken);
const guildId = process.argv[2]; // opcional: registra só num servidor (aparece na hora, bom para testes)
const route = guildId ? Routes.applicationGuildCommands(config.discordClientId, guildId) : Routes.applicationCommands(config.discordClientId);
const r = await rest.put(route, { body: commands });
console.log(`✅ ${r.length} comandos registrados ${guildId ? "no servidor " + guildId : "globalmente (podem levar alguns minutos para aparecer)"}.`);
