# Modo juego y plan de energía: Vigia decía «apagado» y estaba encendido

## Qué pasaba (probado en la VM VigiaLab, Windows 10.0.26300)

**Modo juego.** Vigia se abre como administrador. Si la cuenta con la que se usa el PC no es de administrador, Windows pide
la contraseña de otra cuenta, y entonces «tu usuario» (HKCU) pasa a ser el de esa otra cuenta. Vigia leía (y cambiaba) el
modo juego de la cuenta equivocada.

| Prueba en la VM | Resultado |
|---|---|
| Configuración de la persona del escritorio: modo juego Activado; la cuenta Administrador lo tiene en 0 | — |
| Vigia sin el arreglo, abierto con la cuenta Administrador | «Apagado: Windows puede actualizar en plena partida.» (el fallo) |
| Vigia con el arreglo, igual | «Encendido.» |

Arreglo: Vigia usa el registro de quien tiene abierta la sesión de Windows donde corre (si es otra cuenta y su registro está
cargado). Si es la misma cuenta, no hay sesión o es una cuenta del sistema, todo sigue como antes. Afecta a lectura y cambios
de lo que es «de tu usuario».

**Plan de energía.** En Windows 11, con el plan Equilibrado se puede elegir en Configuración > Energía el modo
«Máximo rendimiento». Es una capa encima del plan: el plan sigue dejando bajar el procesador, así que Vigia decía que no.

| Prueba en la VM | Resultado |
|---|---|
| Equilibrado, modo normal | Sugerencia de plan (como antes) |
| Equilibrado + «Máximo rendimiento» (`powercfg /overlaysetactive`) | Ahora cuenta como puesto: «Usas «Equilibrado» con el modo de energía «Máximo rendimiento» de Windows.» |

Si se pide el plan de Vigia a mano, se aplica igual aunque Windows esté en «Máximo rendimiento».

## Pruebas

- Autotest: «tu usuario: con Vigia abierta con otra cuenta de administrador, se lee el registro de quien usa el PC»,
  «misma cuenta, sin sesión, registro sin cargar o cuenta de sistema → HKCU de siempre» y «el modo «Máximo rendimiento» de
  Windows cuenta como puesto».
- Autotest «lo de «tu usuario» (modo juego incluido) se lee y se cambia en el registro de quien usa el PC»: comprueba la
  ruta real del registro. Control: con el arreglo quitado falla (1 FAIL). Autotest completo: 1100 OK, 0 FAIL.
- Control en la VM: la misma build con el arreglo desactivado vuelve a decir «Apagado».
- En el PC de desarrollo (misma cuenta) no cambia nada: modo juego «Encendido.», plan «High performance».

## Sin comprobar

- El PC del amigo: no sé si su caso es este (otra cuenta) o es otro. Si con esta versión le sigue saliendo mal, hace falta el
  resumen («Copiar resumen») y saber si su cuenta es de administrador.

Herramienta del laboratorio, fuera de Vigia: la VM se maneja con PowerShell Direct; la cuenta Administrador de la VM se activó
con una contraseña aleatoria para la prueba y la VM se devolvió a su punto de antes.
