# Vigia

Optimizador y monitor para PCs con Windows 10/11, pensado para jugar. Gratis, sin anuncios, sin cuentas y con el código a la vista.

[Read in English](README.md).

**Descarga:** https://vigiaos.vercel.app · [Última versión](https://github.com/JcperezDev/vigia/releases/latest)

## Qué hace

- **Monitor:** CPU, GPU, memoria y discos con los mismos contadores del Administrador de tareas, más la temperatura del procesador cuando hay una fuente compatible y una lectura válida (no todos los procesadores lo son), y qué programa está gastando de más.
- **Modo simple:** unas preguntas (impresora, red, apps de Windows…) y Vigia hace el resto.
- **Ajustes, Juegos y Memoria:** ajustes de Windows explicados uno a uno, FPS reales antes y después, perfil para Fortnite, resolución estirada con estimación de FPS y liberación de memoria automática.
- **Apps de Windows, Inicio de Windows, Almacenamiento:** quitar lo que sobra, apagar lo que arranca solo y limpiar archivos temporales y la Papelera.
- **Diagnóstico, Salud de discos, BIOS:** revisa el PC y explica qué conviene cambiar. La BIOS solo se lee; Vigia nunca escribe en ella.
- **ISO de Windows:** crea una ISO limpia a partir de la oficial (sin anuncios, cuenta local, sin TPM ni Secure Boot, sin recopilación de datos ni BitLocker automático) y la pasa a un USB.

## Seguridad

- **Copia antes de cada cambio.** La primera vez guarda cómo estaba el sistema; cada ajuste se puede deshacer y «Volver a como estaba» lo devuelve todo.
- **Tus archivos no salen.** Envía datos de uso anónimos una vez al día (qué pantallas y funciones usas, tu Windows, la versión y los errores) y los apagas en Configuración › Datos de uso, donde el botón «Ver» te enseña lo que saldría. Nunca tus archivos, tus carpetas ni tu nombre. También pregunta a GitHub si hay versión nueva (se puede apagar). Ver [Privacidad](https://vigiaos.vercel.app/privacidad.html).
- **Actualizaciones firmadas.** El actualizador comprueba una firma ECDSA antes de instalar.
- **No hace cosas peligrosas:** no apaga Defender, UAC ni las protecciones de la CPU; el único driver que puede poner es PawnIO (código abierto y firmado, incluido sin cambios y comprobado por SHA-256) para ver los grados del procesador, y solo si dices que sí; al desinstalar Vigia se quita solo si lo puso Vigia; no toca antitrampas ni procesos de juegos (solo archivos de configuración, con el juego cerrado).

## Compilar

Necesitas el SDK de .NET 10 en Windows.

```
cd app/Vigia
dotnet build -c Release
bin/Release/net10.0-windows/win-x64/Vigia.exe
```

Vigia pide permisos de administrador porque cambia ajustes de Windows.

## Estructura

| Carpeta | Contenido |
|---|---|
| `app/Vigia` | La app (.NET 10, WinForms + WebView2; la interfaz está en `wwwroot`) |
| `app/Puente` | Instalador y actualizador |
| `landing` | La web (https://vigiaos.vercel.app) |
| `tools` | Publicación, traducciones, iconos, fondo y pruebas en máquina virtual |

## Apoyar

Vigia es gratis. Si te sirve: dale una estrella, compártela o [dona con PayPal](https://www.paypal.com/donate/?hosted_button_id=6N3GP8FABMQ9U). ¿Algo falla o se te ocurre una mejora? Abre un [issue](https://github.com/JcperezDev/vigia/issues).

## Licencia

[GPL-3.0](LICENSE). Vigia es software libre: puedes usarla, leerla, modificarla y compartirla. Si repartes una versión modificada, tiene que ir con su código y con esta misma licencia.

Las versiones hasta la 0.20.0 salieron con licencia MIT y de la 0.21.0 a la 0.21.23 con PolyForm Noncommercial 1.0.0; quien las tenga conserva ese permiso para esas versiones. Componentes de terceros en [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
