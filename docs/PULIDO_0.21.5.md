# Pulido 0.21.5 (rama pulido-0215, sin publicar)

Trabajo de la noche del 1 de noviembre de 2026. Todo es local: sin push, sin release y sin desplegar la web.

## Qué cambió (commit 9431c6d)

**Menos ruido en los módulos**
- Los estados normales e informativos salen en gris. El ámbar queda para lo que pide atención: avisos de seguridad, bloqueos de Store y confirmaciones.
- Las explicaciones largas (memoria, comparativas, guía de secciones) están plegadas en «¿Cómo funciona?».
- Juegos ya no muestra «Todo aprovechado». El diagnóstico solo cuenta problemas y cosas por revisar.
- Las tarjetas de ISO no usan colores de alerta como adorno. Se mantiene «Borra la memoria».

**Seguridad**
- Puente solo descarga por HTTPS. Acepta http únicamente si la dirección es de este mismo PC (servidor de pruebas). La firma Ed25519 y el SHA-256 se siguen verificando antes de instalar.
- Puente comprueba también la dirección final tras una redirección: si una respuesta lleva la descarga a http de otro equipo, se corta antes de escribir nada. Hallazgo de gravedad media de la revisión de Codex (commit siguiente a 9431c6d).
- Inicio: el ayudante con permisos solo cambia o quita un elemento si está en el inventario que leyó Vigia (`Startup.Known`, en `AdminOps`). No se puso dentro de `Set` porque «apagar todo» lo llama en bucle y leería el inventario completo una vez por elemento.
- ISO y USB: las rutas se validan también cuando Vigia ya está elevada. Se rechazan índices inválidos, comillas y flujos alternativos NTFS.
- `ipconfig.exe` y `bcdedit.exe` se llaman con ruta absoluta del sistema.
- El Explorador (`/select`) se abre con ruta fija del sistema y una ruta validada, sin pasar por el shell.

**Rendimiento y bugs**
- El hardware se inicia fuera del hilo de la ventana. Se liberan el temporizador y los `Process` enumerados.
- Discos: las filas se reutilizan y los dibujos se agrupan con `requestAnimationFrame`.
- Tras un error genérico, los botones vuelven a su texto normal. El reinicio a BIOS se puede reintentar si falla.
- La fecha de la BIOS ya no sale con un día menos.
- Las actualizaciones asíncronas de Juegos y el aviso de frecuencia de pantalla capturan sus excepciones.

## Pruebas que pasaron (PC de desarrollo)

| Prueba | Resultado |
|---|---|
| Compilación Vigia (`tools/dev.sh --compilar`) | rc 0, sin warnings |
| Compilación Puente Release | rc 0 |
| `--selftest` | 529 OK / 0 FAIL |
| ui-net / monitor / terms / bios / iso / bench | 59 / 71 / 33 / 30 / 36 / 24 OK, 0 FAIL |
| ui-simple-games / ui-apps | 70 / 46 OK, 0 FAIL |
| ui-functional | OK |
| i18n-check | 0 errores |
| landing-safe | 27 OK / 0 FAIL |

## Sensores: «Stale» no era un fallo

Sin una ventana de Vigia **de la misma instalación** abierta, el servicio de sensores no lee el hardware ni escribe el dato. Por eso el dato envejece y una lectura desde otra carpeta (por ejemplo `out/dev`) dice «Stale». Prueba real: con la Vigia dev instalada abierta en modo captura, `--sensor-read` dio «Ok» a los 8, 20 y 35 s, con CPU entre 52 y 56 °C y temperatura de la RAM.

## Web (commit 5f6c2e9, sin desplegar)

- La versión de respaldo del botón de descarga pasa a 0.21.4. La huella y el «0 de 71» siguen ligados al archivo que VirusTotal analizó; con GitHub, la página cambia sola a la huella publicada y esconde el 0/71.
- Fuera «código abierto» del texto para compartir, porque la licencia PolyForm Noncommercial no es de código abierto. Ahora dice «con el código a la vista», en los 5 idiomas.
- Capturas nuevas de Modo simple y Monitor en 5 idiomas, con datos reales de sensores, y `og-en.png` regenerada desde `og/og.html`.
- Las capturas salen de la build dev; solo se ocultó la etiqueta «Dev» con CSS en una copia aparte.

## Pendiente (necesita decisión o una PC distinta)

- Desplegar la web: necesita «sí».
- Publicar 0.21.5: necesita «publica 0.21.5» y una firma B nueva.
- Instalar y desinstalar 0.21.4 en una PC de prueba con Defender activo y revisar el historial de protección.
- Probar Juegos con una instalación limpia en otra PC.
- SmartScreen: elegir entre certificado OV, Microsoft Store o dejar el aviso explicado.
