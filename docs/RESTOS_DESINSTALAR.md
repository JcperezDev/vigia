# Restos al desinstalar

Cuando desinstalas un programa desde Apps y su desinstalador termina, Vigia busca lo que dejó y lo quita sola,
sin lista que marcar (`Leftovers.AfterUninstall`, llamado desde `Program.cs`, mensaje `appsLeftAuto`):

- Carpetas de tu usuario (AppData, Local, Programs) → a la Papelera de reciclaje (se pueden recuperar).
- Claves del registro del programa → borradas, con copia antes en Copias de seguridad («Volver a poner el registro»).
- Se queda sin tocar, y se enseña con su motivo: lo que usa otro programa instalado, lo que está abierto y lo de todo
  el equipo (Archivos de programa, ProgramData, HKLM) si Vigia no es administrador.
- Si el programa sigue instalado (cancelaste su desinstalador), no se toca nada.

Usa la misma búsqueda y las mismas protecciones que el botón de antes: `Remove` vuelve a mirar cada resto justo antes
de quitarlo. «Quitar a la fuerza» (desinstalador roto) sigue enseñando la lista con casillas.

Pruebas: autotest «restos al desinstalar» (carpetas y claves de prueba reales) y `tools/ui-restos-auto-test.js`.

## Lo de todo el equipo, en el mismo paso

Antes, si Vigia no estaba abierta como administrador, lo de todo el equipo (Archivos de programa, ProgramData y sus claves en HKLM)
se quedaba en la lista con casilla apagada. Ahora, al desinstalar:

1. La ventana quita lo de tu usuario (como antes).
2. Si queda algo de todo el equipo, el ayudante con permisos (`appsLeftMachine`) lo quita en el mismo paso. Si el ayudante no
   estaba abierto, Windows pide permiso (UAC) una vez.
3. Las dos partes salen juntas en un solo resultado.

El ayudante vuelve a comprobar que el programa ya no está instalado. Aplica los mismos límites: solo carpetas con el nombre del
programa, nada de otro programa ni abierto, nada de Windows ni Microsoft. Las carpetas van a la Papelera y las claves se guardan
antes en Copias de seguridad. Lo de tu usuario no lo toca: eso lo hace la ventana, que es tu usuario de verdad.

Si dices que no al permiso, o falla, lo de todo el equipo se queda como estaba y se dice:
«Lo de todo el equipo se quedó: hace falta tu permiso de administrador.». Lo que se quedó conserva su botón «Abrir».

Verificado (autotest, carpetas inventadas en una carpeta temporal): el ayudante quita lo de todo el equipo y no toca lo de tu usuario;
si el programa sigue instalado, no toca nada; el resultado llega entero por JSON; el resultado junto suma lo quitado; lo que no
pudo quitar sigue saliendo con su motivo; si dices que no, todo queda como estaba. Sin probar: una desinstalación real con UAC.

## Caché del actualizador (apps Electron)

Algunos programas hechos con Electron dejan su instalador en `%LOCALAPPDATA%\<paquete>-updater`. Por ejemplo, TL Optimizer dejó
`@tl-optimizerdesktop-updater\installer.exe` (124 MB), y Vigia no lo veía. Ahora cuenta como resto suyo si el nombre
compacto coincide o le sobra poco (como mucho 10 letras). Nunca se toman nombres de menos de 6 letras, y tampoco si otro
programa instalado encaja mejor (`Leftovers.UpdaterOf`). Autotest con casos buenos y malos, más la búsqueda en carpetas de prueba.

En este PC (por orden del usuario) se mandaron a la Papelera `AppData\Roaming\TL Optimizer`, `AppData\Local\TL Optimizer`
y `C:\Program Files\TL Optimizer` (esta con UAC). `@tl-optimizerdesktop-updater` sigue ahí: no estaba en la lista autorizada.
