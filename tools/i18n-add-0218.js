// Sugerencias con botones para solucionarlas e input lag medido a fondo y novedades (0.21.8) en en/pt/fr/de. Uso: node tools/i18n-add-0218.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  "¿Seguro? Reiniciar": [
    "Sure? Restart",
    "Tem certeza? Reiniciar",
    "Sûr ? Redémarrer",
    "Sicher? Neu starten"
  ],
  "Abrir Apps de inicio": [
    "Open Startup apps",
    "Abrir Aplicativos de inicialização",
    "Ouvrir Applications de démarrage",
    "Autostart-Apps öffnen"
  ],
  "Abrir Conexiones de red": [
    "Open Network connections",
    "Abrir Conexões de rede",
    "Ouvrir Connexions réseau",
    "Netzwerkverbindungen öffnen"
  ],
  "Abrir el Administrador de dispositivos": [
    "Open Device Manager",
    "Abrir o Gerenciador de dispositivos",
    "Ouvrir le Gestionnaire de périphériques",
    "Geräte-Manager öffnen"
  ],
  "Abrir el Administrador de tareas": [
    "Open Task Manager",
    "Abrir o Gerenciador de tarefas",
    "Ouvrir le Gestionnaire des tâches",
    "Task-Manager öffnen"
  ],
  "Abrir Energía y batería": [
    "Open Power & battery",
    "Abrir Energia e bateria",
    "Ouvrir Alimentation et batterie",
    "Netzbetrieb und Akku öffnen"
  ],
  "Abrir Gráficos": [
    "Open Graphics",
    "Abrir Gráficos",
    "Ouvrir Graphiques",
    "Grafik öffnen"
  ],
  "Abrir Modo de energía": [
    "Open Power mode",
    "Abrir Modo de energia",
    "Ouvrir Mode d'alimentation",
    "Energiemodus öffnen"
  ],
  "Abrir Modo de juego": [
    "Open Game Mode",
    "Abrir Modo de jogo",
    "Ouvrir Mode Jeu",
    "Spielmodus öffnen"
  ],
  "Abrir Pantalla avanzada": [
    "Open Advanced display",
    "Abrir Vídeo avançado",
    "Ouvrir Affichage avancé",
    "Erweiterte Anzeige öffnen"
  ],
  "Abrir Plan de energía": [
    "Open Power plan",
    "Abrir Plano de energia",
    "Ouvrir Mode de gestion de l'alimentation",
    "Energiesparplan öffnen"
  ],
  "Actualiza el driver de ese dispositivo o desconéctalo para probar.": [
    "Update that device's driver, or unplug it to test.",
    "Atualize o driver desse dispositivo ou desconecte-o para testar.",
    "Mettez à jour le pilote de ce périphérique ou débranchez-le pour tester.",
    "Aktualisiere den Treiber dieses Geräts oder steck es zum Testen ab."
  ],
  "Buscar drivers en Windows Update": [
    "Look for drivers in Windows Update",
    "Procurar drivers no Windows Update",
    "Chercher des pilotes dans Windows Update",
    "Treiber in Windows Update suchen"
  ],
  "Descargar el driver de AMD": [
    "Download the AMD driver",
    "Baixar o driver da AMD",
    "Télécharger le pilote AMD",
    "AMD-Treiber herunterladen"
  ],
  "Descargar el driver de Intel": [
    "Download the Intel driver",
    "Baixar o driver da Intel",
    "Télécharger le pilote Intel",
    "Intel-Treiber herunterladen"
  ],
  "Descargar el driver de NVIDIA": [
    "Download the NVIDIA driver",
    "Baixar o driver da NVIDIA",
    "Télécharger le pilote NVIDIA",
    "NVIDIA-Treiber herunterladen"
  ],
  "Después vuelve a medir con el botón.": [
    "Then measure again with the button.",
    "Depois meça de novo com o botão.",
    "Ensuite, mesurez à nouveau avec le bouton.",
    "Miss danach mit dem Knopf noch einmal."
  ],
  "Driver más lento: {0} ({1})": [
    "Slowest driver: {0} ({1})",
    "Driver mais lento: {0} ({1})",
    "Pilote le plus lent : {0} ({1})",
    "Langsamster Treiber: {0} ({1})"
  ],
  "Drivers de tu placa": [
    "Your motherboard's drivers",
    "Drivers da sua placa-mãe",
    "Pilotes de votre carte mère",
    "Treiber deines Mainboards"
  ],
  "En 1,5 s el procesador se paró {0}, la más larga de {1} ms.": [
    "In 1.5 s the processor stopped {0}, the longest for {1} ms.",
    "Em 1,5 s o processador parou {0}, a mais longa de {1} ms.",
    "En 1,5 s, le processeur s'est arrêté {0}, la plus longue pendant {1} ms.",
    "In 1,5 s hat der Prozessor {0} angehalten, am längsten {1} ms."
  ],
  "En la medición a fondo, {0} llegó a tardar {1} de una vez.": [
    "In the full measurement, {0} took as long as {1} in one go.",
    "Na medição completa, {0} chegou a levar {1} de uma vez.",
    "Lors de la mesure complète, {0} a pris jusqu'à {1} d'un coup.",
    "Bei der gründlichen Messung brauchte {0} auf einmal bis zu {1}."
  ],
  "En la medición a fondo, lo más largo fue {0} ({1}).": [
    "In the full measurement, the longest was {0} ({1}).",
    "Na medição completa, o mais longo foi {0} ({1}).",
    "Lors de la mesure complète, le plus long a été {0} ({1}).",
    "Bei der gründlichen Messung war das Längste {0} ({1})."
  ],
  "En la prueba rápida el procesador no se trabó.": [
    "In the quick test the processor didn't stall.",
    "No teste rápido o processador não travou.",
    "Lors du test rapide, le processeur ne s'est pas bloqué.",
    "Im Schnelltest ist der Prozessor nicht hängen geblieben."
  ],
  "Guarda lo que tengas abierto y reinicia cuando termines de jugar.": [
    "Save what you have open and restart when you're done playing.",
    "Salve o que tiver aberto e reinicie quando terminar de jogar.",
    "Enregistrez ce que vous avez d'ouvert et redémarrez quand vous avez fini de jouer.",
    "Speichere, was offen ist, und starte neu, wenn du fertig gespielt hast."
  ],
  "La laptop se calentará y hará más ruido; se deshace en Copias.": [
    "The laptop will run hotter and louder; undo it in Backups.",
    "O laptop vai esquentar e fazer mais barulho; desfaça em Cópias.",
    "Le portable chauffera et fera plus de bruit ; annulez-le dans Copies.",
    "Der Laptop wird wärmer und lauter; rückgängig machen unter Sicherungen."
  ],
  "Listo: máximo rendimiento mientras esté enchufada. Se deshace en Copias o en Configuración.": [
    "Done: best performance while plugged in. Undo it in Backups or in Settings.",
    "Pronto: máximo desempenho enquanto estiver na tomada. Desfaça em Cópias ou em Configurações.",
    "C'est fait : performances maximales sur secteur. Annulez-le dans Copies ou dans Paramètres.",
    "Fertig: beste Leistung am Netzteil. Rückgängig unter Sicherungen oder in den Einstellungen."
  ],
  "Listo. Se nota después de reiniciar. Se deshace en Copias.": [
    "Done. It takes effect after a restart. Undo it in Backups.",
    "Pronto. Faz efeito depois de reiniciar. Desfaça em Cópias.",
    "C'est fait. Effet après redémarrage. Annulez-le dans Copies.",
    "Fertig. Wirkt nach einem Neustart. Rückgängig unter Sicherungen."
  ],
  "Lo más largo: {0}": [
    "Longest: {0}",
    "O mais longo: {0}",
    "Le plus long : {0}",
    "Am längsten: {0}"
  ],
  "Medido a fondo el {0} durante {1} s": [
    "Fully measured on {0} for {1} s",
    "Medido a fundo em {0} durante {1} s",
    "Mesuré en détail le {0} pendant {1} s",
    "Gründlich gemessen am {0} für {1} s"
  ],
  "Medido a fondo: ningún driver tardó más de {0}.": [
    "Fully measured: no driver took longer than {0}.",
    "Medido a fundo: nenhum driver levou mais de {0}.",
    "Mesuré en détail : aucun pilote n'a pris plus de {0}.",
    "Gründlich gemessen: kein Treiber brauchte länger als {0}."
  ],
  "Medido. Revisando otra vez…": [
    "Measured. Checking again…",
    "Medido. Verificando de novo…",
    "Mesuré. Nouvelle vérification…",
    "Gemessen. Prüfe erneut…"
  ],
  "Medir la red otra vez": [
    "Measure the network again",
    "Medir a rede de novo",
    "Mesurer à nouveau le réseau",
    "Netzwerk erneut messen"
  ],
  "Medir qué driver es": [
    "Find out which driver it is",
    "Medir qual driver é",
    "Mesurer quel pilote c'est",
    "Messen, welcher Treiber es ist"
  ],
  "Midiendo los drivers: {0} de {1} s. Usa el PC como siempre mientras tanto.": [
    "Measuring drivers: {0} of {1} s. Use the PC as usual meanwhile.",
    "Medindo os drivers: {0} de {1} s. Use o PC normalmente enquanto isso.",
    "Mesure des pilotes : {0} sur {1} s. Utilisez le PC normalement pendant ce temps.",
    "Treiber werden gemessen: {0} von {1} s. Nutze den PC währenddessen wie immer."
  ],
  "Modo de energía": [
    "Power mode",
    "Modo de energia",
    "Mode d'alimentation",
    "Energiemodus"
  ],
  "Modo de energía a máximo rendimiento": [
    "Power mode to best performance",
    "Modo de energia em máximo desempenho",
    "Mode d'alimentation sur performances maximales",
    "Energiemodus auf beste Leistung"
  ],
  "modo de energía desconocido.": [
    "unknown power mode.",
    "modo de energia desconhecido.",
    "mode d'alimentation inconnu.",
    "unbekannter Energiemodus."
  ],
  "No pude leer el modo de energía.": [
    "I couldn't read the power mode.",
    "Não consegui ler o modo de energia.",
    "Impossible de lire le mode d'alimentation.",
    "Ich konnte den Energiemodus nicht lesen."
  ],
  "opción de arranque no permitida.": [
    "boot option not allowed.",
    "opção de inicialização não permitida.",
    "option de démarrage non autorisée.",
    "Startoption nicht erlaubt."
  ],
  "Para jugar, pásala a máximo rendimiento con el botón.": [
    "For gaming, switch it to best performance with the button.",
    "Para jogar, passe para máximo desempenho com o botão.",
    "Pour jouer, passez en performances maximales avec le bouton.",
    "Zum Spielen stell ihn mit dem Knopf auf beste Leistung."
  ],
  "Pásala a máximo rendimiento con el botón, o elige otro modo en Configuración › Sistema › Energía y batería.": [
    "Switch it to best performance with the button, or pick another mode in Settings › System › Power & battery.",
    "Passe para máximo desempenho com o botão, ou escolha outro modo em Configurações › Sistema › Energia e bateria.",
    "Passez en performances maximales avec le bouton, ou choisissez un autre mode dans Paramètres › Système › Alimentation et batterie.",
    "Stell ihn mit dem Knopf auf beste Leistung oder wähle einen anderen Modus unter Einstellungen › System › Netzbetrieb und Akku."
  ],
  "Poner máximo rendimiento": [
    "Set best performance",
    "Pôr máximo desempenho",
    "Passer en performances maximales",
    "Beste Leistung einstellen"
  ],
  "Por debajo de 1 ms casi nunca se nota en el juego.": [
    "Under 1 ms you almost never notice it in games.",
    "Abaixo de 1 ms quase nunca se nota no jogo.",
    "Sous 1 ms, ça ne se sent presque jamais en jeu.",
    "Unter 1 ms merkt man es im Spiel fast nie."
  ],
  "Probar el mando en Windows": [
    "Test the controller in Windows",
    "Testar o controle no Windows",
    "Tester la manette dans Windows",
    "Controller in Windows testen"
  ],
  "Prueba rápida: {0} de más de 1 ms en 1,5 s": [
    "Quick test: {0} over 1 ms in 1.5 s",
    "Teste rápido: {0} de mais de 1 ms em 1,5 s",
    "Test rapide : {0} de plus de 1 ms en 1,5 s",
    "Schnelltest: {0} über 1 ms in 1,5 s"
  ],
  "Puede ser un driver o solo otro programa ocupando el procesador: la prueba rápida no distingue.": [
    "It could be a driver or just another program using the processor: the quick test can't tell them apart.",
    "Pode ser um driver ou só outro programa ocupando o processador: o teste rápido não distingue.",
    "Ce peut être un pilote ou simplement un autre programme qui occupe le processeur : le test rapide ne fait pas la différence.",
    "Es kann ein Treiber sein oder nur ein anderes Programm, das den Prozessor belegt: der Schnelltest unterscheidet das nicht."
  ],
  "Pulsa «Medir qué driver es»: tarda 30 s y Windows pide permiso.": [
    "Press «Find out which driver it is»: it takes 30 s and Windows asks for permission.",
    "Clique em «Medir qual driver é»: leva 30 s e o Windows pede permissão.",
    "Appuyez sur « Mesurer quel pilote c'est » : ça prend 30 s et Windows demande l'autorisation.",
    "Drück «Messen, welcher Treiber es ist»: dauert 30 s, und Windows fragt nach der Erlaubnis."
  ],
  "Quítalo con el botón: Vigia guarda copia antes.": [
    "Remove it with the button: Vigia saves a backup first.",
    "Remova com o botão: o Vigia guarda uma cópia antes.",
    "Retirez-le avec le bouton : Vigia fait une copie avant.",
    "Entferne es mit dem Knopf: Vigia legt vorher eine Sicherung an."
  ],
  "Quitar el HPET forzado": [
    "Remove forced HPET",
    "Remover o HPET forçado",
    "Retirer le HPET forcé",
    "Erzwungenes HPET entfernen"
  ],
  "Quitar el reloj HPET forzado": [
    "Remove the forced HPET clock",
    "Remover o relógio HPET forçado",
    "Retirer l'horloge HPET forcée",
    "Erzwungene HPET-Uhr entfernen"
  ],
  "Reinicio cancelado.": [
    "Restart canceled.",
    "Reinício cancelado.",
    "Redémarrage annulé.",
    "Neustart abgebrochen."
  ],
  "Reloj HPET forzado": [
    "Forced HPET clock",
    "Relógio HPET forçado",
    "Horloge HPET forcée",
    "Erzwungene HPET-Uhr"
  ],
  "Se nota después de reiniciar.": [
    "It takes effect after a restart.",
    "Faz efeito depois de reiniciar.",
    "Effet après redémarrage.",
    "Wirkt nach einem Neustart."
  ],
  "Si arranca solo con Windows, quítalo de Apps de inicio.": [
    "If it starts with Windows, remove it from Startup apps.",
    "Se ele inicia com o Windows, tire-o de Aplicativos de inicialização.",
    "S'il démarre avec Windows, retirez-le des Applications de démarrage.",
    "Wenn es mit Windows startet, nimm es aus den Autostart-Apps."
  ],
  "Si el juego reconoce tu mando sin él, ciérralo antes de jugar desde el Administrador de tareas.": [
    "If the game recognizes your controller without it, close it from Task Manager before playing.",
    "Se o jogo reconhece seu controle sem ele, feche-o pelo Gerenciador de tarefas antes de jogar.",
    "Si le jeu reconnaît votre manette sans lui, fermez-le depuis le Gestionnaire des tâches avant de jouer.",
    "Wenn das Spiel deinen Controller ohne es erkennt, schließ es vor dem Spielen im Task-Manager."
  ],
  "Si notas tirones, actualiza ese driver.": [
    "If you notice stutters, update that driver.",
    "Se notar travadas, atualize esse driver.",
    "Si vous remarquez des saccades, mettez à jour ce pilote.",
    "Wenn du Ruckler merkst, aktualisiere diesen Treiber."
  ],
  "Sin input lag de drivers": [
    "No input lag from drivers",
    "Sem input lag de drivers",
    "Pas d'input lag dû aux pilotes",
    "Kein Input-Lag durch Treiber"
  ],
  "Te dice qué driver es y qué hacer con él.": [
    "It tells you which driver it is and what to do about it.",
    "Diz qual driver é e o que fazer com ele.",
    "Il vous dit quel pilote c'est et quoi en faire.",
    "Es sagt dir, welcher Treiber es ist und was du tun kannst."
  ],
  "Tus drivers van bien, con algún pico": [
    "Your drivers are fine, with the odd spike",
    "Seus drivers vão bem, com algum pico",
    "Vos pilotes vont bien, avec quelques pics",
    "Deine Treiber laufen gut, mit vereinzelten Spitzen"
  ],
  "un driver": [
    "a driver",
    "um driver",
    "un pilote",
    "ein Treiber"
  ],
  "Un driver traba tu PC: {0}": [
    "A driver is stalling your PC: {0}",
    "Um driver trava seu PC: {0}",
    "Un pilote bloque votre PC : {0}",
    "Ein Treiber bremst deinen PC aus: {0}"
  ],
  "Veces de 1 ms o más: {0}": [
    "Times of 1 ms or more: {0}",
    "Vezes de 1 ms ou mais: {0}",
    "Fois de 1 ms ou plus : {0}",
    "Mal 1 ms oder länger: {0}"
  ],
  "Ver cómo hacerlo en la BIOS": [
    "See how to do it in the BIOS",
    "Ver como fazer na BIOS",
    "Voir comment faire dans le BIOS",
    "Ansehen, wie es im BIOS geht"
  ],
  "Ver redes Wi-Fi": [
    "See Wi-Fi networks",
    "Ver redes Wi-Fi",
    "Voir les réseaux Wi-Fi",
    "WLAN-Netze anzeigen"
  ],
  "Vigia notó una pausa del sistema": [
    "Vigia noticed a system pause",
    "O Vigia notou uma pausa do sistema",
    "Vigia a remarqué une pause du système",
    "Vigia hat eine Systempause bemerkt"
  ],
  "Windows no dejó cambiar el modo de energía.": [
    "Windows wouldn't change the power mode.",
    "O Windows não deixou mudar o modo de energia.",
    "Windows n'a pas laissé changer le mode d'alimentation.",
    "Windows ließ den Energiemodus nicht ändern."
  ],
  "Windows no dejó cambiarlo: {0}": [
    "Windows wouldn't change it: {0}",
    "O Windows não deixou mudar: {0}",
    "Windows n'a pas laissé le modifier : {0}",
    "Windows ließ es nicht ändern: {0}"
  ],
  "Windows no lo cambió.": [
    "Windows didn't change it.",
    "O Windows não mudou.",
    "Windows ne l'a pas modifié.",
    "Windows hat es nicht geändert."
  ],
  "Ya estaba bien: Windows no fuerza el reloj HPET.": [
    "It was already fine: Windows isn't forcing the HPET clock.",
    "Já estava certo: o Windows não força o relógio HPET.",
    "C'était déjà bon : Windows ne force pas l'horloge HPET.",
    "War schon in Ordnung: Windows erzwingt die HPET-Uhr nicht."
  ],
  "Ya estaba en máximo rendimiento.": [
    "It was already on best performance.",
    "Já estava em máximo desempenho.",
    "C'était déjà en performances maximales.",
    "War schon auf beste Leistung."
  ],
  "Sugerencias que te ayudan a arreglarlo": ["Suggestions that help you fix it", "Sugestões que ajudam a resolver", "Des suggestions qui vous aident à corriger", "Vorschläge, die dir beim Beheben helfen"],
  "Sugerencias: cada aviso trae su botón para solucionarlo. Abre justo la página de Windows o del fabricante que toca, mide otra vez o reinicia (pide confirmar y se puede cancelar).": ["Suggestions: each warning has a button to fix it. It opens the exact Windows or manufacturer page you need, measures again, or restarts (asks to confirm and can be canceled).", "Sugestões: cada aviso traz um botão para resolver. Abre exatamente a página do Windows ou do fabricante, mede de novo ou reinicia (pede confirmação e pode ser cancelado).", "Suggestions : chaque avertissement a son bouton pour corriger. Il ouvre la page exacte de Windows ou du fabricant, mesure à nouveau ou redémarre (demande confirmation et peut être annulé).", "Vorschläge: Jede Warnung hat einen Knopf zum Beheben. Er öffnet genau die passende Seite von Windows oder vom Hersteller, misst erneut oder startet neu (fragt nach und lässt sich abbrechen)."],
  "Modo de energía de la laptop y reloj HPET forzado: se cambian con un botón; Vigia guarda copia antes y se deshace en Copias.": ["Laptop power mode and forced HPET clock: change them with a button; Vigia saves a backup first and you can undo it in Backups.", "Modo de energia do laptop e relógio HPET forçado: mudam com um botão; o Vigia guarda uma cópia antes e dá para desfazer em Cópias.", "Mode d'alimentation du portable et horloge HPET forcée : ils se changent avec un bouton ; Vigia fait une copie avant et on peut annuler dans Copies.", "Energiemodus des Laptops und erzwungene HPET-Uhr: per Knopf änderbar; Vigia legt vorher eine Sicherung an, rückgängig unter Sicherungen."],
  "Input lag: la prueba rápida ya no culpa a los drivers por una pausa suelta. El botón «Medir qué driver es» mide 30 s y, con eso, Vigia nombra el driver real y te da dónde descargarlo.": ["Input lag: the quick test no longer blames drivers for a single pause. The «Find out which driver it is» button measures for 30 s, and with that Vigia names the real driver and tells you where to download it.", "Input lag: o teste rápido não culpa mais os drivers por uma pausa isolada. O botão «Medir qual driver é» mede 30 s e, com isso, o Vigia diz o driver real e onde baixá-lo.", "Input lag : le test rapide n'accuse plus les pilotes pour une pause isolée. Le bouton « Mesurer quel pilote c'est » mesure 30 s et, avec ça, Vigia nomme le vrai pilote et indique où le télécharger.", "Input-Lag: Der Schnelltest beschuldigt bei einer einzelnen Pause nicht mehr die Treiber. Der Knopf «Messen, welcher Treiber es ist» misst 30 s, danach nennt Vigia den echten Treiber und wo du ihn herunterlädst."],
  "Red por juego: aclara que el total de cada DNS no es tu ping en la partida.": ["Network per game: makes clear that each DNS total isn't your in-match ping.", "Rede por jogo: deixa claro que o total de cada DNS não é seu ping na partida.", "Réseau par jeu : précise que le total de chaque DNS n'est pas votre ping en partie.", "Netzwerk pro Spiel: stellt klar, dass die Summe jedes DNS nicht dein Ping im Match ist."],
  "No es tu ping en la partida: ese lo mide el juego hasta su servidor de partida y no cambia con el DNS.": ["This isn't your in-match ping: the game measures that to its match server, and DNS doesn't change it.", "Não é seu ping na partida: esse o jogo mede até o servidor da partida, e o DNS não muda.", "Ce n'est pas votre ping en partie : le jeu le mesure jusqu'à son serveur de partie, et le DNS ne le change pas.", "Das ist nicht dein Ping im Match: den misst das Spiel bis zu seinem Match-Server, und der DNS ändert ihn nicht."]
};
// texto técnico que no se traduce
const SAME = ['/deletevalue {current} useplatformclock', 'dd/MM HH:mm', 'result bad'];
const sf = path.join(dir, 'same.json'); const same = JSON.parse(fs.readFileSync(sf, 'utf8').replace(/^\ufeff/, ''));
let sa = 0; for (const s of SAME) if (!same.includes(s)) { same.push(s); sa++; }
fs.writeFileSync(sf, JSON.stringify(same, null, 1).replace(/\n/g, '\r\n') + '\r\n'); console.log(`same: +${sa}`);
const langs = ['en', 'pt', 'fr', 'de'];
for (const [i, lang] of langs.entries()) {
  const f = path.join(dir, `${lang}.json`);
  const raw = fs.readFileSync(f, 'utf8');
  const bom = raw.charCodeAt(0) === 0xfeff;
  const d = JSON.parse(bom ? raw.slice(1) : raw);
  let added = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw new Error(`faltan idiomas: ${es}`);
    if (d[es] !== tr[i]) { d[es] = tr[i]; added++; }
  }
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + JSON.stringify(d));
  console.log(`${lang}: +${added}`);
}
