# Nexus Arcade

App no estilo Omlet Arcade: contas, gravação de tela, lives, guildas com chat e **multiplayer de Minecraft Bedrock pela internet sem servidor e sem conta Xbox**.

```
nexus-arcade/
├─ backend/   Node.js — API, chat (Socket.IO), lives (RTMP→HLS), relay UDP do Minecraft
├─ android/   App Android (Kotlin + Jetpack Compose)
└─ .github/workflows/build-apk.yml   Gera o APK automaticamente no GitHub
```

## 1. Gerar o APK (sem instalar nada no PC)

1. Crie um repositório no GitHub e envie esta pasta inteira (pode ser pelo site: *Add file → Upload files*).
2. Abra a aba **Actions** — o workflow **Gerar APK** roda sozinho (≈5 min).
3. Baixe em **Releases → apk-latest → NexusArcade.apk** (abre direto do celular).

Pelo Android Studio também funciona: abra a pasta `android/` e use *Build → Build APK*.

Antes de gerar, troque o servidor padrão em `android/app/build.gradle.kts` (`DEFAULT_SERVER`). Também dá para trocar na tela de login do app.

## 2. Subir o backend (VPS)

Requisitos: Node.js 22.13+ e ffmpeg (para as lives).

```bash
cd backend
cp .env.example .env      # edite PUBLIC_HOST e JWT_SECRET
npm install
npm start
```

Portas a liberar no firewall:

| Porta | Protocolo | Uso |
|---|---|---|
| 3000 | TCP | API + chat |
| 1935 | TCP | Envio das lives (RTMP) |
| 8000 | TCP | Assistir lives (HLS) |
| 19200 | **UDP** | Relay do Minecraft |

Teste do túnel: `npm test`.

## 3. Como funciona o multiplayer sem contas

O Minecraft Bedrock deixa qualquer pessoa da mesma Wi-Fi entrar em um mundo aberto para LAN, sem login Xbox. O app faz a internet parecer uma rede local:

```
Minecraft (amigo)  →  Nexus (amigo)  →  relay UDP  →  Nexus (dono)  →  Minecraft (dono)
   127.0.0.1:19132     finge ser um        repassa      um socket por     mundo aberto
                       servidor LAN        pacotes      jogador           para LAN
```

- **Dono:** abre o mundo com "Visível para jogadores da LAN", vai na aba Minecraft → Detectar → Compartilhar.
- **Amigo:** toca em Entrar → abre o Minecraft → **Jogar → Amigos**. O mundo aparece lá.
- Se não aparecer (algumas redes/aparelhos bloqueiam broadcast), use **Modo Servidor** e adicione `127.0.0.1`, porta `19140`.
- As versões do Minecraft precisam ser iguais.
- No PC (Bedrock para Windows): `node tools/mc-tunnel.js host|join|list --api http://SERVIDOR:3000 --login USUARIO --password SENHA [--room CODIGO]`.

## 4. Funções

| Aba | O que tem |
|---|---|
| Início | Lives ao vivo agora, vídeos recentes, player com chat da live |
| Minecraft | Compartilhar mundo (público ou só para uma guilda), lista de mundos online em tempo real |
| Gravar | Gravação de tela em MP4 (com microfone opcional), publicar no perfil, live da tela com áudio do jogo (Android 10+) e chat |
| Guildas | Criar, explorar, entrar/sair, chat em tempo real, cargos (líder/admin/membro), expulsar/promover |
| Perfil | Nível/XP, seguidores, edição de nome e bio |

## 5. Observações

- O tráfego é HTTP/RTMP sem criptografia (bom para testes). Em produção, coloque HTTPS na frente (Nginx + Certbot) e remova `network_security_config.xml`.
- A biblioteca de live é a RootEncoder (`2.4.5`). Se o build reclamar dela, ajuste a versão no `app/build.gradle.kts`.
- Se o Android fechar o app enquanto você joga, desative a otimização de bateria do Nexus Arcade.
