# BIOS MSI: por qué Windows no da los nombres y cómo leerlos (solo lectura)

Placa probada: MSI MAG B650 TOMAHAWK WIFI (MS-7D75), BIOS 1.R3 (AMI). Fecha: 2026-11-01.

## Qué pasa
- `GetBiosSetting` (WMI de MSI) responde, pero sin nombres: la placa no publica la lista de ajustes en Windows.
- Los ajustes viven en la variable UEFI `Setup` ({EC87D643-EBA4-4BB5-A1E5-3F3E36B20DA9}), 3.054 bytes, solo números.
- Los nombres («Re-Size BAR Support», «AMD fTPM Switch», …) y en qué byte cae cada uno están en el archivo de la BIOS (formularios HII/IFR + tabla de textos en-US), no en Windows. Otras herramientas los sacan de ahí.

## Ruta probada (solo lectura, nada escrito)
1. Con permisos de administrador y `SeSystemEnvironmentPrivilege`, `GetFirmwareEnvironmentVariableExW("Setup", guid)` → 3.054 bytes (atributos 0x7). Sin driver.
2. Bajar la BIOS oficial de MSI de la misma versión: `https://download.msi.com/bos_exe/mb/7D75v1R3.zip` (16,8 MB; dentro `E7D75AMS.1R3`, 32 MB). Es un archivo de datos: se lee, no se ejecuta.
3. Descomprimir las secciones LZMA del firmware, ubicar los formularios IFR (`EFI_IFR_FORM_SET`) y la tabla de textos `en-US`.
4. El formulario principal (37.011 operaciones, 2.194 preguntas) usa la variable `Setup`. Cada pregunta da nombre, desplazamiento, tamaño y opciones.
5. Leer el byte de `Setup` en ese desplazamiento y traducirlo con las opciones.

## Resultado en esta PC (leído, coincide con lo que Windows ya mostraba)
| Ajuste | Valor |
|---|---|
| Re-Size BAR Support | Enabled |
| Above 4G memory | Enabled |
| CSM Support / modo | Disabled / UEFI |
| AMD fTPM Switch | Enabled |
| Fast Boot | Disabled |
| ErP Ready | Disabled |
| EXPO | Profile 1 |
| Global C-state Control | Auto |
| SVM Enable | Auto |
| Precision Boost Overdrive | Auto |

## Límites
- Hay preguntas repetidas por familia de CPU (RPL/PHX/STX) con el mismo nombre en distintos bytes; 948 de 1.246 visibles dependen de condiciones que este lector aún no evalúa (operadores 0x2F y 0x45). Hay que resolverlas antes de mostrar todo.
- La BIOS bajada debe ser exactamente la versión instalada; si no coincide, no se muestra nada.
- Escribir en `Setup` está fuera: regla vigente «Vigia nunca escribe en la BIOS; solo lee y recomienda». Un byte mal puesto puede dejar la PC sin arrancar. Si algún día se decide, haría falta: decisión explícita del usuario, copia previa del `Setup`, misma versión de BIOS, lista cerrada de ajustes y aviso.

## Pendiente para llevarlo a Vigia
- Lector IFR en C# (solo lectura), descarga de la BIOS oficial por modelo y versión con caché, comparación de versión, y evaluar condiciones de visibilidad.

## Variables auxiliares (visibilidad)

La placa decide qué menús muestra con otras variables suyas (`MsiOcInfoFlag`, `SystemAccess`, `AmiAmdSbSuppressIfSetupData`, `AmdPcieDeviceCount`, `AmiGopPolicySetupData`, `SecureBoot`…). Vigia las **lee** (nunca las escribe) para evaluar las condiciones `suppressif`/`grayoutif`. Verificado solo con datos simulados: sin ellas, 1.818 de 1.965 ajustes quedaban «sin confirmar» y solo 17 se podían cambiar; con ellas a cero, 310 sin confirmar y 117 cambiables. Los números reales dependen de los valores de tu placa y aún no se han leído en el PC real.

## Menús que enseña MSI (verificado 2026-11-04)

La imagen trae dos juegos de menús en el mismo formulario: las pestañas clásicas de AMI (Main, Advanced, Chipset… formularios 10002–10007) y los menús de MSI Click BIOS (Settings 10008, Overclocking 10010, M-Flash 10011, OC Profiles 10012), todos enlazados desde el formulario raíz 10001. MSI solo enseña los suyos. El lector ahora guarda los enlaces entre menús (REF, 139 en esta imagen) y Vigia solo da por visible un ajuste si se llega a su menú desde los de MSI con las condiciones del enlace cumplidas; lo que cuelga solo de las pestañas de AMI queda «sin confirmar» y no se puede cambiar. Ejemplo: había dos «Re-Size BAR Support»; el editable ahora es el de Settings › Advanced › PCIe Subsystem Settings (11961), no el escondido de AMI (10116).

Primera lectura real (`--bios-leer`, con UAC, solo lectura) en este PC el 2026-11-04 a las 15:03: 1.965 ajustes, BitLocker «off». Con esos valores y el filtro de menús: 63 visibles, 228 sin confirmar, 1.674 ocultos, y 18 cambiables (Wake Up Event ×4, MSI Driver Utility Installer, Re-Size BAR, ASPM de la CPU, Power LED, aviso de temperatura y de ventilador, Graphics Card Detection, SATA Hot Plug ×4, ErP Ready, Restore after AC Power Loss, Memory Changed Detect). Re-Size BAR, Above 4G y EXPO ya están encendidos, así que no hay recomendaciones para este PC.

Bloqueados además por nombre: NX Mode (Windows 11 lo necesita), Loadline Calibration, protecciones de sobrecorriente/temperatura/fallo de energía, DigitALL Power, PSS/PPC, C-state, OC Explore Mode, «Workaround», Chassis Intrusion y los «Gen Switch» de PCIe.

## Primera escritura real (2026-11-04 15:27, MS-7D75 1.R3)

Prueba con un ajuste inofensivo (ACPI Settings › Power LED, byte 459, Blinking → Dual Color), con UAC, sin reiniciar:

- Antes de arreglar `SystemAccess`, la app real daba 0 cambiables: esa variable de AMI (con qué contraseña se entró al menú) no existe desde Windows y MSI pone en gris casi todo si no se sabe. Ahora, si no se puede leer, se toma 0 (administrador). Con eso: 18 cambiables, Power LED entre ellos.
- `SetFirmwareEnvironmentVariableEx` sobre `Setup` devolvió **ERROR_WRITE_PROTECT (19)**. La placa protege `Setup` desde Windows. Releída después: SHA-256 `a7a469e7…` igual que antes; **no cambió nada**.
- Vigia ahora lo detecta: si la escritura da 19 y la relectura es igual, borra la copia que acaba de hacer, guarda `escritura-bloqueada.json` (placa, versión y hash de imagen) y deja la BIOS en solo lectura con el motivo. No vuelve a intentarlo con esa placa y esa BIOS.
- Conclusión: en esta placa con esta BIOS los cambios solo se pueden hacer entrando a la BIOS al encender (tecla Supr). Vigia sigue mostrando los ajustes y las recomendaciones.
