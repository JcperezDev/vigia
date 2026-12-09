# Vigia 0.21.3 (borrador, sin publicar)

- «Actualizar» y «Reparar» ya no escriben nunca en Archivos de programa. Si la carpeta de Vigia está protegida, se abre su Puente; si no lo está (o no se pudo comprobar, o falta Puente), Vigia baja el Puente firmado a una carpeta temporal nueva y lo abre: él pide permiso (UAC), actualiza y deja la carpeta protegida. Se acabó «No pude bajar Puente: acceso denegado».
- Nunca se abre un Puente publicado más viejo que el instalado.
- Red, más tranquila: los datos de tu conexión van en una rejilla corta; la medición se queda con normal, peor 5 %, variación y perdidos; en «Ajustes de red» solo se abre lo que afecta. Lo que otro programa cambió sin efecto en el juego va plegado bajo una línea, y lo que está como viene en Windows, en otra.
- «Nagle» ahora se llama por lo que hace: «Acuse TCP inmediato (TcpAckFrequency)». Vigia explica que TCPNoDelay ya no lo lee Windows 10/11 y que en juegos por UDP (Valorant, Fortnite, CS2) no cambia nada. El botón dice «Dejarlo como viene en Windows», guarda copia y no se pulsa solo.
- Herramientas: un programa instalado muestra su logo aunque no esté en la carpeta de siempre (se busca también el icono que registró su instalador y la carpeta de paquetes de WinGet). Uno sin instalar lleva un monograma neutro en vez de la flecha de descarga. Nada se descarga para poner logos.

Si vienes de 0.21.0 o 0.21.1 y «Actualizar» da «acceso denegado»: baja Vigia-Setup.exe de https://vigiapc.vercel.app o de la página de la versión y ábrelo. Esas versiones ya instaladas no se pueden arreglar desde dentro.

Riesgo conocido: el Puente temporal vive en una carpeta de tu usuario mientras pide permiso, igual que Vigia-Setup.exe en Descargas. Su firma se comprueba antes de guardarlo y Puente se bloquea a sí mismo al subir con UAC.

Pendiente: prueba de punta a punta (Puente temporal → UAC → instala) con una versión publicada más nueva; solo se puede hacer al publicar.
- La animación de entrada sale siempre; ya no hay casilla para apagarla en Configuración.
- «Protecciones» pasa a Ajustes como «Lo que no se toca», al final de la lista.
- Analizar tapa la sección con una animación «Analizando…» hasta que llega el resultado.
- Después de aplicar un cambio que salió bien, Vigia vuelve a leer la sección («Comprobando que se aplicó…») para que se vea lo que quedó.
- Red, más tranquila: arriba una sola tarjeta con si hay conexión, qué DNS usas y cuál respondió más rápido; debajo, los DNS ordenados por lo que tardan desde tu conexión, con barra, tiempo y «En uso». «Usar» solo se ve fijo en el recomendado; en los demás, al pasar el ratón.
- Red: botón «Volver a automático» cuando el DNS está puesto a mano (pide confirmar y guarda copia). Se añade Control D a la prueba de DNS.
- Red: el tiempo del DNS ya no se presenta como si fuera tu ping. Arriba sale aparte «Ping a internet», medido de verdad, y se aclara que el de la partida va al servidor del juego.
- La animación de entrada sale también cada vez que vuelves a abrir Vigia desde minimizada o desde la bandeja, no solo al arrancar. Un clic la salta.
- (interno) La publicación reutiliza el mismo Vigia-Setup.exe mientras Puente no cambie, byte a byte, para que SmartScreen no lo trate como un programa nuevo en cada versión.
- Red: «Vaciar DNS» (lo mismo que ipconfig /flushdns, sin permisos) y «Renovar IP» (pide al router que confirme tu dirección, sin soltarla antes; solo si la da el router, pide confirmar y permiso de Windows). Están en «Tu conexión».
