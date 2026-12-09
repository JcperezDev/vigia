# USB de instalación de Windows (todo desde Vigia)

Quien la usa solo pone la memoria: Vigia baja la ISO oficial de Microsoft (o usa una que ya tengas), la ve al
conectarla, pide confirmar con nombre y tamaño, la borra, la prepara y copia Windows. Sin programas aparte, sin
PowerShell y sin consolas.

## Cómo lo hace (código: `app/Vigia/IsoNative.cs`, `app/Vigia/IsoUsb.cs`)

| Paso | API de Windows |
|---|---|
| Montar la ISO | `virtdisk.dll` (`OpenVirtualDisk` + `AttachVirtualDisk`, solo lectura y sin letra). Se desmonta al cerrar el handle. |
| Ver memorias | WMI `root\Microsoft\Windows\Storage` `MSFT_Disk` + `Win32_DiskDrive` (medio extraíble). |
| Avisar al conectar | `WM_DEVICECHANGE` en la ventana; la UI vuelve a mirar solo en «Windows ISO» y sin grabar. |
| Borrar y preparar | `MSFT_Disk.Clear` / `Initialize` / `CreatePartition`, `MSFT_Volume.Format` (FAT32), `MSFT_Partition.AddAccessPath`. |
| Archivos de más de 4 GB | `dism.exe /Split-Image` a `install.swm` (como documenta Microsoft). |
| Vaciar caché | `FlushFileBuffers` sobre el volumen. |
| PCs antiguos | Lee el primer sector del disco y el de la partición y comprueba firma, partición activa FAT32 y código de arranque. |

## Qué memorias se ofrecen

Solo USB, medio **extraíble**, de 7 a 256 GB, que no sea el disco de arranque ni el del sistema. Los discos externos
USB «fijos» quedan fuera. Justo antes de borrar se vuelve a comprobar número y número de serie.

## Opciones

- **PC moderno (UEFI)**, por defecto: GPT + FAT32.
- **También para PCs antiguos (BIOS)**: MBR con partición activa FAT32 (arranca en BIOS y en UEFI). Si al terminar el
  disco o la partición no traen código de arranque, Vigia lo dice en vez de «Listo».
- Partición: toda la memoria hasta 32 GB (lo que Windows formatea en FAT32); en memorias mayores el resto queda libre.

## Verificado (2026-11-04)

- Autotest 1071 OK / 0 FAIL, con la sección «USB de instalación (sin PowerShell)»: reglas de qué memoria se ofrece,
  tamaño de la partición, comprobación de los sectores de arranque, que `Ps` no exista, montaje real de una ISO
  pequeña creada en el momento (se lee y se desmonta) y lectura real de los 3 discos de este PC (el de Windows no se ofrece).
- `ui-iso-test` 48 OK / 0 FAIL: lista sola al poner la memoria, «Bajar de Microsoft» en el paso del USB, confirmación
  con nombre y tamaño, la opción de PCs antiguos llega al comando, nada se borra sin confirmar.
- `--usb list` en este PC: `[]` (no hay memoria conectada).

## Sin probar todavía

- Grabar una memoria real (UEFI y PCs antiguos) y arrancar desde ella: necesita una memoria que designes y tu orden.
- Que `MSFT_Volume.Format` deje código de arranque para BIOS: se comprueba al terminar; sin memoria real no está visto.

## Opciones de Windows 11 en el USB

Dos casillas, apagadas por defecto:

- «Instalar en PCs sin TPM 2.0, Secure Boot ni 4 GB de RAM» (solo Windows 11; se oculta con Windows 10).
- «Cuenta local, sin cuenta de Microsoft».

Si se marca alguna, Vigia deja `autounattend.xml` en la raíz de la memoria con la misma respuesta que la ISO a medida
(`IsoBuild.UsbUnattend`). Pone solo lo marcado, nunca toca discos ni guarda contraseñas. Sin marcar nada, la memoria
queda igual que la ISO.

Pruebas: autotest «USB: sin marcar nada no se añade respuesta…» y `tools/ui-iso-test.js` (se ofrecen apagadas, va solo
lo marcado y no se pueden cambiar mientras graba). No probado todavía con una memoria real.
