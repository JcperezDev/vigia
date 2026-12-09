# Logos de Herramientas

Los programas conocidos de Herramientas que no están instalados muestran su logo desde
`app/Vigia/wwwroot/marcas/apps/<id>.png` (PNG 64×64, fondo transparente). Van dentro de Vigia: la app no descarga nada.
Si el programa está instalado, se sigue usando el icono de su propio archivo.

| id | Programa | De dónde salió el logo |
|---|---|---|
| cpuz | CPU-Z | cpuid.com, `medias/images/softwares/cpu-z.svg` |
| gpuz | GPU-Z | Wikipedia (en), `GPU-Z_icon.png` |
| hwinfo | HWiNFO | hwinfo.com, `favicon.ico` (256×256; esquinas blancas pasadas a transparente) |
| procexp | Process Explorer | github.com/microsoft/Procexp-Mac, `AppIcon` 64×64 |
| afterburner | MSI Afterburner | filehorse.com, icono de la ficha (recortado en círculo) |
| ddu | Display Driver Uninstaller | github.com/Wagnard/display-drivers-uninstaller, `DDU.ico` (256×256) |
| inspector | NVIDIA Profile Inspector | github.com/Orbmu2k/nvidiaProfileInspector, `n1.ico` (48×48) |
| autoruns | Autoruns | Wikimedia Commons, `Autoruns_logo.svg` |

Son marcas de sus dueños; el dueño de Vigia pidió ponerlas (2026-11-04). Prueba: `tools/ui-tools-test.js`
(falla si un programa conocido vuelve al monograma o si el logo no carga a 64×64).
