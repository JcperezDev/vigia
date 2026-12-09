# Vigia 0.21.4 (borrador, sin publicar)

- El nombre se escribe «Vigia», sin tilde, en toda la app, el instalador, la web y el fondo de pantalla.
- Juegos: el modo juego se lee también del interruptor de Configuración de Windows 11 (AutoGameModeEnabled). Antes solo se miraba la clave de Windows 10 (AllowAutoGameMode) y, si otro programa la había dejado en 0, Vigia decía «Apagado» aunque Windows lo tuviera encendido.
- Juegos: si el plan «Vigia» sigue creado pero Windows está usando otro, Vigia lo dice tal cual y el botón «Volver al plan de Vigia» reactiva el que ya existe, sin crear otro.
- Puente (2.0.5) ya no lanza sc.exe, PowerShell ni cmd.exe:
  - el servicio de sensores se registra con la API de servicios de Windows (advapi32);
  - los accesos directos de Escritorio e Inicio se crean con la API de accesos directos de Windows (IShellLink);
  - al desinstalar, Puente.exe se marca para que Windows lo borre en el próximo reinicio (antes se borraba con un cmd.exe oculto).
- Donaciones: se quitó la frase «Es opcional y no desbloquea nada».

## Por qué el cambio en Puente

El 1-nov-2026 Microsoft Defender marcó Puente.exe 2.0.4 como «Behavior:Win32/Persistence.A!ml» y Vigia-Setup.exe (el mismo archivo) como troyano en un PC de usuario. Es una detección por comportamiento («!ml» = modelo automático), no una firma de virus: en VirusTotal ese archivo (SHA-256 91a133a2…bb33) daba 0 detecciones, Microsoft incluido.

Puente 2.0.4 hacía tres cosas que esos modelos vigilan en un programa sin firma: crear un servicio de arranque automático como SYSTEM con varias llamadas a sc.exe, crear accesos directos con PowerShell oculto y guion codificado (-EncodedCommand), y borrarse con un cmd.exe oculto. Microsoft no publica qué disparó la alerta, así que esto es la sospecha principal, no una causa confirmada. 2.0.5 deja de hacer las tres.

## Verificado (2026-11-01, PC de desarrollo)

- Vigia y Puente compilan sin avisos. Selftest 529 OK / 0 FAIL. i18n-check 0 errores.
- Pruebas de interfaz: ISO 36/0, BIOS 30/0, Red 59/0, Términos 33/0, Juegos 70/0, web 27/0. Contrato de sensores OK (incluye que sc.exe, PowerShell y cmd.exe no vuelvan a Puente).
- Pantalla de «Vigia quitada» de Puente revisada en español, inglés y alemán.
- Puente 2.0.5 sin publicar: SHA-256 7ddc87fa54f6a6df8eca95750d282e47cace1a8a691e86aa68990cfbd85d8132 (out/puente-sin-sc, con sensores).

## Pendiente antes de publicar

- tools\admin-pruebas.ps1 en una consola de administrador (puente-test con los accesos directos nuevos y svc-api-test con un servicio de prueba). Pide UAC; no se ha corrido.
- Instalar, actualizar y desinstalar en un PC de prueba con Defender encendido y comprobar en el historial de protección que no sale ninguna alerta.
- Subir el Puente nuevo a VirusTotal y, si Defender lo sigue marcando, enviarlo a Microsoft como falso positivo (lo decide el propietario).
- Probar el panel Juegos en el PC donde salió mal (modo juego encendido en Configuración y plan «Vigia» puesto).
- Rehacer las capturas de la web, que todavía dicen «Vigía».
- El aviso de SmartScreen y este tipo de alertas solo bajan de verdad con Puente firmado con certificado de editor: la decisión sigue abierta.
