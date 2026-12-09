# Inicio elevado público — 0.21.12 / Puente 2.0.8

## Español — decisión y límites

Por orden explícita del dueño, la versión pública usa `requireAdministrator`: toda la ventana y WebView2 quedan con permisos de administrador. El escudo y el aviso UAC al abrirla manualmente son efectos esperados y aceptados, no un error de firma. UAC no se desactiva ni se cambian sus políticas. La primera autorización sigue siendo necesaria. Una vulnerabilidad en la interfaz tiene ahora mayor impacto: esta decisión aumenta la superficie privilegiada; los filtros nativos y catálogos embebidos siguen siendo necesarios.

El inicio de sesión usa Task Scheduler 2 nativo (sin `schtasks`, `sc`, PowerShell ni CMD), `HighestAvailable` + `InteractiveToken`, SID de la cuenta del escritorio, acción fija `Vigia.exe --tray`. Solo se registra desde `%ProgramFiles%\Vigia\versiones\<versión>\Vigia.exe`, con propietario y permisos comprobados en el árbol completo y sus ancestros. No se permite `dev`, `out`, AppData, UNC, enlaces ni variables de entorno para eludir la comprobación. Una sesión 0 o una cuenta UAC distinta de la del escritorio no registra ni relanza la GUI: falla cerrado, con diagnóstico. No hay interfaz como SYSTEM.

La tarea `\Vigia Inicio <SID>` tiene dueño Administradores y DACL protegida, control total solo para SYSTEM/Administradores. `TASK_DONT_ADD_PRINCIPAL_ACE` evita añadir escritura implícita al usuario. Se comprueban XML, acción única, principal, disparador y descriptor antes de modificar/borrar; se lee de nuevo después de escribir. La creación es create-only si no había tarea para no sobrescribir una colisión de nombre. Las tareas no relacionadas no se enumeran ni se borran.

Se conserva el estado de Run (incluido `StartupApproved`) y de tareas válidas al migrar o actualizar. Apagar deja una tarea **deshabilitada**: conserva el opt-out incluso si settings.json no se puede guardar. Desinstalar elimina solo la tarea propia validada. El encendido de fábrica sigue siendo una sola vez y no afecta a dev. Una tarea histórica se reconoce por ruta conocida, esquema, misma cuenta y parámetros limitados; se admite el retraso PT20S y el nombre DOMAIN\usuario que generaba 0.20.17. Nunca se ejecuta ni vuelve a registrar su acción escribible. Una tarea histórica ambigua se deja intacta: requiere revisión, no se presume que sea propia por llamarse Vigia.exe.

La sustitución mantiene una copia en memoria del XML/SDDL **ya protegido**, verifica la nueva tarea y solo entonces retira las fuentes antiguas. Si falla la escritura o su comprobación, restaura esa copia segura (o quita la recién creada); nunca restaura una tarea antigua insegura. Un corte tras crear puede dejar entradas duplicadas: `--tray` no muestra la ventana de una instancia existente. No se promete rollback atómico de Task Scheduler + HKCU ante una caída del sistema. El instalador vuelve a apuntar el inicio a la versión activa y al rollback; las copias históricas de ajustes no cambian de formato.

`--tray` conserva la ventana invisible y fuera de la barra, y el icono la despierta mediante `SetRestingAsync(false)`; un segundo `--tray` no la muestra. La UI ya administradora ejecuta operaciones directamente: no crea otro broker/UAC. Puente comprueba `--install-check` heredando su token ya autorizado (evita error 740) y solo relanza con esa misma cuenta/sesión y archivos protegidos. El canal dev mantiene un manifiesto independiente `asInvoker`, sin inicio automático.

## English — release note

The public app now runs entirely as administrator, as explicitly requested. The shield and manual-launch UAC prompt are expected; no UAC policy is weakened. Windows logon uses a protected, user-specific interactive highest-privilege task and starts only in the system tray. Disabled startup remains disabled, including across upgrades. Only a verified Program Files installation may register it; development/output folders, writable code, links, SYSTEM UI and a different desktop identity are refused. Uninstall deletes only a validated owned task. This increases the privileged UI attack surface. Real elevated install/logon/UAC/recovery/uninstall testing is still required; unit tests are not certification.

## Português — nota da versão

Por solicitação explícita do proprietário, o aplicativo público inteiro é executado como administrador. O escudo e o aviso UAC ao abrir manualmente são esperados; nenhuma política UAC é enfraquecida. Ao entrar no Windows, uma tarefa interativa protegida e específica do usuário abre apenas o ícone na bandeja. A inicialização desativada continua desativada nas atualizações. Somente a instalação verificada em Arquivos de Programas pode registrar a tarefa; pastas dev/out, código gravável, links, interface SYSTEM e outra conta do desktop são recusados. A desinstalação remove apenas uma tarefa própria validada. A superfície privilegiada da interface aumenta. Instalação elevada, entrada no Windows, UAC, recuperação e desinstalação reais ainda precisam ser testadas; testes unitários não são certificação.

## Français — note de version

À la demande explicite du propriétaire, l’application publique s’exécute entièrement en tant qu’administrateur. Le bouclier et l’autorisation UAC au lancement manuel sont attendus ; aucune politique UAC n’est affaiblie. À l’ouverture de session Windows, une tâche interactive protégée, propre à l’utilisateur et avec les privilèges les plus élevés ouvre uniquement l’icône de notification. Le démarrage désactivé reste désactivé lors des mises à jour. Seule l’installation vérifiée dans Program Files peut enregistrer cette tâche ; dev/out, code modifiable, liens, interface SYSTEM et autre compte du bureau sont refusés. La désinstallation supprime uniquement une tâche propre validée. La surface d’attaque privilégiée de l’interface augmente. Les essais réels d’installation élevée, de connexion, d’UAC, de récupération et de désinstallation restent requis ; les tests unitaires ne valent pas certification.

## Deutsch — Versionshinweis

Auf ausdrücklichen Wunsch des Eigentümers wird die öffentliche App vollständig als Administrator ausgeführt. Schildsymbol und UAC-Abfrage beim manuellen Öffnen sind erwartet; keine UAC-Richtlinie wird abgeschwächt. Bei der Windows-Anmeldung startet eine geschützte, benutzerspezifische interaktive Aufgabe mit höchsten Rechten nur das Symbol im Infobereich. Ausgeschalteter Autostart bleibt auch nach Updates ausgeschaltet. Nur eine überprüfte Installation unter Programme darf die Aufgabe registrieren; dev/out, beschreibbarer Code, Links, SYSTEM-Oberfläche und ein anderes Desktop-Konto werden abgelehnt. Die Deinstallation entfernt nur eine überprüfte eigene Aufgabe. Die privilegierte Angriffsfläche der Oberfläche wächst. Echte Tests für erhöhte Installation, Anmeldung, UAC, Wiederherstellung und Deinstallation stehen noch aus; Unit-Tests sind keine Zertifizierung.

## Consecuencia de compatibilidad y revisión interna

Puente 2.0.8 fija **0.21.12 como mínimo de instalación/rollback**: versiones anteriores no saben desactivar la nueva tarea protegida. Las copias de ajustes históricas siguen siendo compatibles; no es una migración de sus formatos. No se permite que abrir una versión vieja guardada vuelva a apuntar el inicio: el destino debe coincidir con `current` de estado.json protegido. Una actualización sin entrada de inicio, incluso anterior al flag de fábrica, conserva el apagado; solo una instalación realmente nueva recibe el encendido de fábrica.

English: Puente 2.0.8 will not install or roll back below 0.21.12 because older apps cannot control the new task. Historical settings backups remain compatible. Only the protected active version can register startup. An upgrade with no startup source preserves off; fresh-install defaults remain on.

Português: O Puente 2.0.8 não instala nem retorna a versões anteriores à 0.21.12, pois elas não controlam a nova tarefa. As cópias históricas de ajustes continuam compatíveis. Apenas a versão ativa protegida registra a inicialização. Uma atualização sem entrada de inicialização preserva a opção desativada; novas instalações mantêm o padrão ativado.

Français : Puente 2.0.8 n’installe aucune version antérieure à 0.21.12 et ne permet pas d’y revenir : ces versions ne contrôlent pas la nouvelle tâche. Les anciennes sauvegardes de réglages restent compatibles. Seule la version active protégée peut enregistrer le démarrage. Une mise à jour sans entrée de démarrage conserve l’option désactivée ; une nouvelle installation conserve l’activation par défaut.

Deutsch: Puente 2.0.8 installiert keine Version vor 0.21.12 und erlaubt keine Rückkehr dorthin, da ältere Apps die neue Aufgabe nicht steuern können. Alte Einstellungssicherungen bleiben kompatibel. Nur die geschützte aktive Version darf den Autostart registrieren. Bei einem Update ohne Autostart-Eintrag bleibt er aus; Neuinstallationen behalten den eingeschalteten Standard.

La revisión interna de fuente encontró seis puntos corregidos antes del commit: ACL estricta para todos los SID antes de ejecutar código elevado, retirada histórica condicionada al éxito de migración, mínimo compatible, apagado histórico sin flag, limpieza de tareas independiente de un EXE sano y seguimiento de `app/Shared` por la barrera de versiones de Puente. La desinstalación se detiene antes de borrar la instalación si no puede comprobar la retirada de su tarea. La eliminación nunca necesita ejecutar el destino: valida propietario/SDDL/XML y misma sesión aun con archivos ausentes o dañados.

## Corrección tras sonda real del Programador de tareas

Una sonda sin permisos (tarea deshabilitada, nombre desechable, borrada al final) mostró que Windows reescribe al leer: `RegistrationInfo/URI` pasa a ser la ruta de la tarea, el `Enabled` por defecto del disparador desaparece y el `UserId` del disparador pasa a `EQUIPO\usuario`. Con la validación anterior, la tarea recién escrita nunca se habría reconocido como propia y el inicio elevado habría fallado cerrado en todos los PCs. Corregido: la marca va en `Description`, `URI` debe ser `\Vigia Inicio <SID>`, el disparador acepta `Enabled` implícito y solo el alias `EQUIPO\usuario` de la misma SID. Pruebas de política: 47 OK, 0 fallos. La sonda elevada con las llamadas COM reales (HighestAvailable + SDDL protegido) queda pendiente de que se cierre el juego.


## Fallo real en la instalación de prueba 0.21.11 → 0.21.12 (2026-11-03 15:09)

La instalación con la candidata firmada `d2a2161` terminó (`estado.json`: `current` 0.21.12, `previous` 0.21.11), pero `puente.log` registró `inicio con Windows: unowned-startup-task` y la interfaz lo repitió a las 15:09:39. El arranque elevado no quedó creado.

Causa, comprobada con una sonda sin permisos (tarea desechable con `Settings/Enabled` en `true` y en `false`, borrada al final): **Windows también quita `<Enabled>true</Enabled>` de `Settings` al leer la tarea**; solo conserva `false`. La sonda anterior solo había probado la tarea deshabilitada. `StartupPolicy.Owned` exigía `true` o `false` explícito, así que la tarea recién escrita se tomaba por ajena. Además, al deshacer, `Delete` volvía a exigir que fuera propia, fallaba y tapaba el error real.

Corregido en `41a7570`: `Settings/Enabled` ausente cuenta como habilitado; al deshacer sin copia previa se borra solo la tarea que esta misma operación acaba de crear (`DeleteCreated`) y se informa el fallo original. Prueba roja: 4 fallos con el código anterior; verde: 53 OK, 0 fallos. Falta la prueba real con permisos sobre la nueva candidata.

## Dos ventanas de Puente

El Puente sin permisos abría su ventana antes de pedir el UAC y se quedaba esperando al Puente con permisos, que abría otra. Resultado: una ventana vacía junto a la de «Cerrando Vigia». Desde `41a7570`, el Puente sin permisos no abre ventana; solo la abre si se cancela el UAC o si falla antes de subir permisos, para avisar. Contrato `puente-elevation-contract`: 3 fallos con el código anterior, OK con el nuevo; lo comprueba también `candidate-check`.

## NVIDIA Control Panel

Sin causa demostrada. El registro del sistema muestra que el perfil del paquete `NVIDIACorp.NVIDIAControlPanel` se cargó a las 15:09:37.205, 70 ms antes de que arrancara el servicio de sensores de Vigia (15:09:37.276) y en el mismo segundo de «sensores: servicio activo». Vigia no llama a NVIDIA ni abre su panel en ninguna parte del código; el servicio de sensores no lee la GPU. El aviso de icono (`SHChangeNotify`) fue a las 15:09:39, después, así que no es la causa. Falta una prueba con permisos: reiniciar solo el servicio de sensores y mirar si el panel vuelve a cargarse.

## Resultados locales de esta rama (sin instalación)

| Comprobación | Resultado observado | Alcance |
|---|---|---|
| Política/transacción enlazada de inicio | 41 OK, 0 fallos | Store fixture; descriptores ACL en memoria y lectura de carpeta temporal; ninguna tarea registrada |
| Compilación pública autocontenida y Puente trimmed 2.0.8 | rc 0 | Compilado, no instalado ni firmado |
| Recurso PE público/dev | requireAdministrator / asInvoker | Recurso leído sin ejecutar el apphost |
| Selftest público vía `dotnet Vigia.dll` | 820 OK, 0 FAIL | Lógica administrada con datos aislados; no elevación real |
| UI de Configuración headless | 40 OK, 0 FAIL | Backend fixture; captura settings-admin.png revisada, párrafo completo sin solapamientos |
| Fixtures generales / discos / salida selftest | 185 / 18 / 18 OK, 0 FAIL | Pruebas aisladas, no operaciones administrativas de producción |
| i18n | en/pt/fr/de: 0 errores, 0 distintas | Catálogo regenerado; no cinco Windows reales |
| Contratos fuente sensores/inicio y autoactualización Puente | rc 0 | Estáticos; descarga local 7 OK y laboratorio de reemplazo 4 OK (sin UAC) |

El primer intento de fixtures se negó por no tener `VIGIA_DATA`; se repitió con carpeta aislada y pasó. El proyecto histórico de fixtures emite el aviso MSB3277 de WindowsBase/WebView2; no fue un error de compilación ni se ocultó como prueba elevada. El arnés de descarga inicialmente no encontró Puente-test: se compiló la variante y entonces pasó. `puente-test.js` se actualizó a versiones fixture >= 0.21.12 y se comprobó sintaxis; **no se ejecutó su instalación administrativa**. No se ejecutó `release.sh` ni se creó/reemplazó una candidata oficial.

## Verificación reproducible (sin instalar)

- `dotnet run --project tools/admin-startup-tests -c Release`: política y transacciones reales enlazadas, almacenamiento de tareas/HKCU en memoria; ACL de carpeta temporal solo leída. Ninguna tarea del host se registra.
- `python tools/admin-startup-contract-test.py`: manifiestos, UI/broker y ausencia de lanzadores shell de persistencia.
- `python tools/admin-manifest-test.py <Vigia.exe-público> [<Vigia.exe-dev>]`: lee RT_MANIFEST del PE sin ejecutarlo; exige requireAdministrator/asInvoker respectivamente.
- `dotnet <Vigia.dll-pública> --selftest <informe>` con `VIGIA_DATA` aislado: prueba a nivel código **sin activar el manifiesto del apphost**. No sustituye a ejecutar el binario público elevado. `release.sh` usa explícitamente este método para las sondas de código y verifica por separado el recurso PE.
- Prueba UI headless `tools/ui-terms-test.js <chrome> <wwwroot-absoluto> <salida>` con backend fixture; no prueba la bandeja nativa.

**HOLD de publicación / no certificado:** antes de distribuir esta decisión se requiere VM aislada con UAC normal y cuenta administradora interactiva: aprobar/rechazar apertura manual; creación y lectura XML/SDDL de la tarea tras instalación; logoff/logon real sin ventana ni UAC extra; clic en bandeja y segunda copia; apagado/actualización/rollback conservando estado; alteración de ACL/archivo y tarea ajena; fallos de registro/recuperación; desinstalación sin borrar tareas ajenas. La compilación trimmed de Puente debe ejercer además sus llamadas COM reales. No se ejecutaron esas operaciones en el host ni se presenta la validación VM histórica de asInvoker como evidencia de este diseño. Firma, instalación y publicación quedan fuera de este trabajo.
