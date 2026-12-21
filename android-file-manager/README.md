# Drizzie Files — gerenciador de arquivos para Android

App nativo (Kotlin + Jetpack Compose, Android 8.0 ou superior) para gerenciar os arquivos do celular,
servidores na nuvem e o computador com Windows.

## Funcionalidades

**Arquivos do celular**
- Armazenamento interno, cartão SD e pendrive (USB OTG), com atalhos para Downloads, Câmera, Imagens etc.
- Copiar, recortar, colar, apagar, renomear, nova pasta/arquivo, propriedades, filtro, ordenação e arquivos ocultos.
- Compactar em `.zip` e extrair `.zip`/`.apk`.
- Abrir com o app padrão, compartilhar e receber arquivos de outros apps ("Compartilhar com… Drizzie Files").
- Usa a permissão **Acesso a todos os arquivos** (Android 11+).

**Pastas que o sistema bloqueia (modo root)**
- Com o aparelho rooteado (Magisk, KernelSU, APatch), o **Modo root** abre o sistema de arquivos inteiro:
  `/data`, `/system`, `/vendor`, `Android/data` e `Android/obb` de outros apps, e assim por diante.
- Quando uma pasta é negada pelo Android, aparece o botão **Abrir como root**.
- `chmod` nas pastas root.
- **Sem root, nenhum app consegue abrir essas pastas.** O Android não permite, e não há como contornar isso só com permissões.

**Nuvem e rede**
- **FTP** e **FTPS** (TLS explícito), com modo passivo ou ativo.
- **SFTP** (SSH), com senha ou chave privada.
- **SMB 2/3**: pastas compartilhadas do Windows, NAS e Samba. Lista os compartilhamentos automaticamente.
- Copiar e mover entre quaisquer locais: celular ⇄ root ⇄ FTP ⇄ SFTP ⇄ Windows.
- Senhas guardadas e criptografadas com o Android Keystore.
- As transferências continuam em segundo plano, com notificação, barra de progresso e botão de cancelar.

**Computador (Windows, Mac ou Linux)**: *Compartilhar via Wi-Fi*
- Liga um servidor no celular. No PC você abre `http://IP-DO-CELULAR:8080/` no navegador para baixar
  arquivos e enviar outros (é só arrastar para a página).
- No **Windows Explorer**, use *Este Computador → Mapear unidade de rede* com o endereço
  `http://IP-DO-CELULAR:8080/dav/`. O celular aparece como uma unidade (ex.: `Z:`) e você copia arquivos
  arrastando, como num pendrive.
- Senha opcional e modo somente leitura.

> **Sobre a Área de Trabalho Remota (RDP):** o RDP serve para controlar a tela do PC; ele não é um
> protocolo de troca de arquivos com o celular. Para enviar arquivos facilmente, o app oferece os dois
> caminhos acima: o celular acessando o PC (SMB) e o PC acessando o celular (Wi-Fi/WebDAV). Fora da rede
> de casa, use uma VPN como Tailscale ou ZeroTier e o IP da VPN.

## Como compilar

Requisitos: JDK 17+ e o Android SDK (ou o Android Studio).

```bash
cd android-file-manager
./gradlew assembleDebug          # APK em app/build/outputs/apk/debug/app-debug.apk
./gradlew testDebugUnitTest      # testes do servidor Wi-Fi/WebDAV
```

Ou abra a pasta `android-file-manager` no Android Studio.

Ao enviar alterações para o GitHub, o workflow `.github/workflows/android-file-manager.yml` compila o APK
e o disponibiliza na aba *Actions* (artefato `drizzie-files-apk`).

## Estrutura

```
app/src/main/java/com/drizzie/files/
├── vfs/        LocalVfs, RootVfs (su), FtpVfs, SftpVfs, SmbVfs: uma interface comum (Vfs)
├── transfer/   TransferManager: copiar/mover/zip/enviar entre quaisquer sistemas
├── server/     WifiShareServer: HTTP + WebDAV para o PC
├── data/       conexões salvas (senhas criptografadas)
├── service/    serviço em primeiro plano (transferências e servidor)
└── ui/         telas em Jetpack Compose
```

## Observações

- O Google Play restringe a permissão "Acesso a todos os arquivos". Para publicar lá, é preciso justificá-la.
  Instalar o APK diretamente funciona normalmente.
- O build `release` usa a chave de debug só para facilitar os testes. Gere uma chave própria antes de distribuir.
