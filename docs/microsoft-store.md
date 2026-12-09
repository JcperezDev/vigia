# Vigia en la Microsoft Store

> **Descartado (2026-11-11).** El dueño decidió no publicar Vigia en la Microsoft Store, ni completa ni en una edición recortada. Vigia se distribuye solo desde las releases de GitHub y winget. Este documento queda como referencia por si se retoma.

Estado al 2026-11-10. Fuentes: [políticas de la Store 7.20](https://learn.microsoft.com/en-us/windows/apps/publish/store-policies)
(publicadas el 15 de septiembre de 2026, en vigor desde el 22 de octubre de 2026),
[declaración de capacidades](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/app-capability-declarations) y
[registro gratis para personas](https://blogs.windows.com/windowsdeveloper/2025/09/10/free-developer-registration-for-individual-developers-on-microsoft-store/).

## Vía 1: instalador .exe (política 10.2.9)

| Requisito | Vigia hoy |
|---|---|
| Instalador .exe o .msi en un enlace HTTPS con versión, que no cambie después de enviarlo | Se cumple: release de GitHub `…/download/vX.Y.Z/…` |
| Instalador completo, no un instalador que descarga al instalar | **Hecho:** `Vigia-Setup-Completo.exe` (`tools/completo.sh`) |
| Instalación silenciosa; se permite el UAC | Se cumple: `--quiet` |
| El instalador y **cada** archivo PE de dentro firmados con un certificado de una CA del Microsoft Trusted Root Program | **No se cumple:** solo hay firma propia (Ed25519/ECDSA) |
| Desinstalación limpia (10.2.7) | Se cumple: `--uninstall` y entrada en Programas |
| **10.2.4:** en general no se permiten drivers ni servicios NT que no sean de Microsoft; los drivers WHCP se ven caso por caso, y hay que declararlos en las notas de certificación | **Riesgo alto:** servicio SYSTEM «Sensores de Vigia» + driver PawnIO |
| **10.2.8:** cambios en Windows solo por métodos soportados y con consentimiento; nada de APIs no documentadas usadas de forma no soportada | **Riesgo:** escritura de BIOS, Curve Optimizer por SMU |

## Vía 2: MSIX (Microsoft firma gratis y quita SmartScreen)

- Para un servicio como SYSTEM hacen falta `packagedServices` + `localSystemServices`. Microsoft lo dice tal cual: *«We don't recommend that you declare this capability in applications that you submit to the Microsoft Store. In most cases, the use of this capability won't be approved.»*
- Para elevar, `allowElevation` se aprueba «con criterios estrictos» y hay que pedirlo antes a reportapp@microsoft.com.
- Un driver de kernel (PawnIO) no puede ir dentro de un MSIX.
- Las actualizaciones pasarían a la Store: no encaja con Puente, que verifica las firmas, guarda la versión anterior y permite volver atrás.

**Conclusión:** con el servicio y el driver, el MSIX lo rechazarían casi seguro. Para la Store, la vía razonable es la del .exe.

## Lo que haría falta para la vía 1

1. **Cuenta individual en Partner Center** (gratis, con verificación de identidad). La hace el dueño.
2. **Certificado de firma de código** (OV, unos 200–400 USD al año, o Azure Trusted Signing si está disponible en el país del dueño). Hay que firmar `Vigia-Setup-Completo.exe` y todos los .exe/.dll del zip **antes** de firmar el manifiesto, porque el zip cambia.
3. **Notas de certificación** que declaren el servicio SYSTEM y PawnIO (10.2.4) y expliquen el consentimiento (riesgos + casilla) en BIOS y Curve Optimizer (10.2.8). La aprobación no está garantizada.
4. Otra opción: **una edición para la Store sin servicio ni PawnIO** (sin sensores de bajo nivel, ni BIOS, ni Curve Optimizer). Es más probable que la aprueben, pero es otro producto que hay que mantener.

El certificado de la vía 1 también arregla SmartScreen para la descarga desde la web.
