// Novedades de 0.21.1 en en/pt/fr/de (mismo formato que i18n-add-sensors.js). Uso: node tools/i18n-add-0211.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  'Grados sin permisos': [
    'Temperatures without admin rights',
    'Graus sem permissões',
    'Températures sans droits',
    'Temperaturen ohne Adminrechte'],
  'El Monitor muestra los grados del procesador sin abrir Vigia como administrador: el instalador deja puesto «Sensores de Vigia», un servicio que solo lee la temperatura mientras Vigia está abierta.': [
    'Monitor shows CPU temperature without running Vigia as administrator: the installer sets up "Vigia Sensors", a service that only reads the temperature while Vigia is open.',
    'O Monitor mostra a temperatura do processador sem abrir o Vigia como administrador: o instalador deixa o «Sensores do Vigia», um serviço que só lê a temperatura enquanto o Vigia está aberto.',
    'Le Moniteur affiche la température du processeur sans lancer Vigia en administrateur : l\'installateur met en place « Capteurs de Vigia », un service qui lit seulement la température pendant que Vigia est ouvert.',
    'Der Monitor zeigt die CPU-Temperatur, ohne Vigia als Administrator zu starten: Das Setup richtet „Vigia-Sensoren“ ein, einen Dienst, der nur die Temperatur liest, solange Vigia offen ist.'],
  'Vigia ya no te sugiere encender el modo juego cuando lo tienes encendido.': [
    'Vigia no longer suggests turning on Game Mode when it is already on.',
    'O Vigia já não sugere ligar o modo de jogo quando ele já está ligado.',
    'Vigia ne propose plus d\'activer le mode Jeu quand il est déjà activé.',
    'Vigia schlägt den Spielmodus nicht mehr vor, wenn er schon an ist.'],
  'Juegos vuelve a mostrar «Tu PC para jugar»: modo juego, Hz de la pantalla, HAGS, plan de energía, RAM a su velocidad y Resizable BAR, con botón para arreglar lo que falta.': [
    'Games shows "Your PC for gaming" again: Game Mode, screen Hz, HAGS, power plan, RAM at its rated speed and Resizable BAR, with a button to fix what is missing.',
    'Jogos volta a mostrar «Seu PC para jogar»: modo de jogo, Hz da tela, HAGS, plano de energia, RAM na velocidade certa e Resizable BAR, com botão para corrigir o que falta.',
    'Jeux affiche à nouveau « Votre PC pour jouer » : mode Jeu, Hz de l\'écran, HAGS, mode d\'alimentation, RAM à sa vitesse et Resizable BAR, avec un bouton pour corriger ce qui manque.',
    'Spiele zeigt wieder „Dein PC zum Spielen“: Spielmodus, Bildschirm-Hz, HAGS, Energieplan, RAM mit Nenntakt und Resizable BAR, mit Knopf zum Beheben.'],
  // modo simple con todo Ajustes en Sí / No, «Tus juegos»
  "Contesta con Sí o No. Lo recomendado ya viene marcado: con un clic se aplica todo.": [
    "Answer Yes or No. The recommended settings are already selected: one click applies everything.",
    "Responda Sim ou Não. O recomendado já vem marcado: com um clique aplica-se tudo.",
    "Répondez Oui ou Non. Le recommandé est déjà coché : un clic applique tout.",
    "Antworte mit Ja oder Nein. Das Empfohlene ist schon ausgewählt: Ein Klick wendet alles an."],
  "Ya viene marcado lo recomendado para tu PC. Cambia lo que quieras y dale a «Optimizar todo».": [
    "What's recommended for your PC is already selected. Change whatever you like and press \"Optimize all\".",
    "O recomendado para o seu PC já vem marcado. Mude o que quiser e clique em «Otimizar tudo».",
    "Le recommandé pour votre PC est déjà coché. Changez ce que vous voulez et cliquez sur « Tout optimiser ».",
    "Das Empfohlene für deinen PC ist schon ausgewählt. Ändere, was du willst, und klicke auf „Alles optimieren“."],
  "{0} ajuste ya está puesto; se cambian en Ajustes.": [
    "{0} tweak is already applied; change it in Tweaks.",
    "{0} ajuste já está aplicado; muda-se em Ajustes.",
    "{0} réglage est déjà appliqué ; il se change dans Réglages.",
    "{0} Einstellung ist schon gesetzt; ändern unter Einstellungen."],
  "{0} ajustes ya están puestos; se cambian en Ajustes.": [
    "{0} tweaks are already applied; change them in Tweaks.",
    "{0} ajustes já estão aplicados; mudam-se em Ajustes.",
    "{0} réglages sont déjà appliqués ; ils se changent dans Réglages.",
    "{0} Einstellungen sind schon gesetzt; ändern unter Einstellungen."],
  "Marcar lo recomendado": [
    "Select the recommended",
    "Marcar o recomendado",
    "Cocher le recommandé",
    "Empfohlenes auswählen"],
  "Lo que cambia: {0}": [
    "What changes: {0}",
    "O que muda: {0}",
    "Ce qui change : {0}",
    "Was sich ändert: {0}"],
  "pide reiniciar": [
    "needs a restart",
    "pede reiniciar",
    "demande un redémarrage",
    "erfordert Neustart"],
  "No marcaste ningún cambio. Igual puedes limpiar y liberar memoria.": [
    "You didn't select any change. You can still clean up and free memory.",
    "Não marcou nenhuma mudança. Ainda pode limpar e liberar memória.",
    "Vous n'avez coché aucun changement. Vous pouvez quand même nettoyer et libérer la mémoire.",
    "Du hast keine Änderung ausgewählt. Aufräumen und Speicher freigeben geht trotzdem."],
  "Más ajustes": [
    "More tweaks",
    "Mais ajustes",
    "Plus de réglages",
    "Weitere Einstellungen"],
  "Tus juegos": [
    "Your games",
    "Seus jogos",
    "Vos jeux",
    "Deine Spiele"],
  "Opciones de Windows para cada juego. No se toca ningún archivo del juego y cada cambio guarda copia.": [
    "Windows options for each game. No game file is touched and every change keeps a backup.",
    "Opções do Windows para cada jogo. Nenhum arquivo do jogo é tocado e cada mudança guarda cópia.",
    "Options Windows pour chaque jeu. Aucun fichier du jeu n'est touché et chaque changement garde une copie.",
    "Windows-Optionen für jedes Spiel. Keine Spieldatei wird angefasst, jede Änderung legt eine Sicherung an."],
  "Gráfica potente: el juego usa la tarjeta dedicada y no la integrada del procesador.": [
    "High-performance GPU: the game uses the dedicated card, not the one built into the processor.",
    "Placa potente: o jogo usa a placa dedicada e não a integrada do processador.",
    "GPU performante : le jeu utilise la carte dédiée et non celle intégrée au processeur.",
    "Leistungsstarke GPU: Das Spiel nutzt die dedizierte Karte statt der im Prozessor."],
  "Pantalla completa clásica: quita la optimización de pantalla completa de Windows. En algunos juegos baja el retraso; en otros no cambia nada.": [
    "Classic fullscreen: turns off Windows fullscreen optimization. In some games it lowers latency; in others it changes nothing.",
    "Tela cheia clássica: desliga a otimização de tela cheia do Windows. Em alguns jogos reduz o atraso; em outros não muda nada.",
    "Plein écran classique : désactive l'optimisation plein écran de Windows. Dans certains jeux elle réduit la latence ; dans d'autres elle ne change rien.",
    "Klassischer Vollbildmodus: schaltet die Vollbildoptimierung von Windows ab. In manchen Spielen sinkt die Verzögerung, in anderen ändert sich nichts."],
  "Buscando juegos…": [
    "Looking for games…",
    "Procurando jogos…",
    "Recherche des jeux…",
    "Suche nach Spielen…"],
  "Gráfica potente": [
    "High-performance GPU",
    "Placa potente",
    "GPU performante",
    "Leistungsstarke GPU"],
  "Pantalla completa clásica": [
    "Classic fullscreen",
    "Tela cheia clássica",
    "Plein écran classique",
    "Klassischer Vollbildmodus"],
  "{0} juego": [
    "{0} game",
    "{0} jogo",
    "{0} jeu",
    "{0} Spiel"],
  "{0} juegos": [
    "{0} games",
    "{0} jogos",
    "{0} jeux",
    "{0} Spiele"],
  "No encontré juegos de Steam, Epic ni Xbox en este PC.": [
    "I didn't find any Steam, Epic or Xbox games on this PC.",
    "Não encontrei jogos da Steam, Epic nem Xbox neste PC.",
    "Je n'ai trouvé aucun jeu Steam, Epic ou Xbox sur ce PC.",
    "Ich habe auf diesem PC keine Spiele von Steam, Epic oder Xbox gefunden."],
  "Ese juego ya no está en la lista.": [
    "That game is no longer on the list.",
    "Esse jogo já não está na lista.",
    "Ce jeu n'est plus dans la liste.",
    "Dieses Spiel ist nicht mehr in der Liste."],
  "Opción desconocida.": [
    "Unknown option.",
    "Opção desconhecida.",
    "Option inconnue.",
    "Unbekannte Option."],
  "Ya estaba así.": [
    "It was already like that.",
    "Já estava assim.",
    "C'était déjà comme ça.",
    "War schon so."],
  "No pude guardar la copia de seguridad; no cambié nada.": [
    "I couldn't save the backup; nothing was changed.",
    "Não consegui guardar a cópia de segurança; não mudei nada.",
    "Je n'ai pas pu enregistrer la sauvegarde ; rien n'a été changé.",
    "Die Sicherung ließ sich nicht speichern; nichts wurde geändert."],
  "No pude cambiarlo: {0}": [
    "I couldn't change it: {0}",
    "Não consegui mudar: {0}",
    "Je n'ai pas pu le changer : {0}",
    "Konnte es nicht ändern: {0}"],
  "{0}: listo. Se nota la próxima vez que abras el juego.": [
    "{0}: done. You'll notice it next time you open the game.",
    "{0}: pronto. Nota-se da próxima vez que abrir o jogo.",
    "{0} : fait. Ça se verra la prochaine fois que vous ouvrirez le jeu.",
    "{0}: fertig. Wirkt beim nächsten Start des Spiels."],
  "{0}: listo. Se puede deshacer en Copias de seguridad.": [
    "{0}: done. You can undo it in Backups.",
    "{0}: pronto. Pode desfazer em Cópias de segurança.",
    "{0} : fait. Vous pouvez l'annuler dans Sauvegardes.",
    "{0}: fertig. Rückgängig unter Sicherungen."],
  "Activar {0}: gráfica potente": [
    "Turn on {0}: high-performance GPU",
    "Ativar {0}: placa potente",
    "Activer {0} : GPU performante",
    "{0}: leistungsstarke GPU an"],
  "Quitar {0}: gráfica potente": [
    "Remove {0}: high-performance GPU",
    "Tirar {0}: placa potente",
    "Retirer {0} : GPU performante",
    "{0}: leistungsstarke GPU aus"],
  "Activar {0}: pantalla completa clásica": [
    "Turn on {0}: classic fullscreen",
    "Ativar {0}: tela cheia clássica",
    "Activer {0} : plein écran classique",
    "{0}: klassischer Vollbildmodus an"],
  "Quitar {0}: pantalla completa clásica": [
    "Remove {0}: classic fullscreen",
    "Tirar {0}: tela cheia clássica",
    "Retirer {0} : plein écran classique",
    "{0}: klassischer Vollbildmodus aus"],
  "{0}: gráfica potente": [
    "{0}: high-performance GPU",
    "{0}: placa potente",
    "{0} : GPU performante",
    "{0}: leistungsstarke GPU"],
  "{0}: pantalla completa clásica": [
    "{0}: classic fullscreen",
    "{0}: tela cheia clássica",
    "{0} : plein écran classique",
    "{0}: klassischer Vollbildmodus"],
  "Modo simple pregunta Sí o No por cada ajuste de Ajustes, con lo recomendado ya marcado: un clic en «Optimizar todo» y se aplica, con copia de seguridad.": [
    "Simple mode asks Yes or No for every tweak in Tweaks, with the recommended ones already selected: one click on \"Optimize all\" applies them, with a backup.",
    "O modo simples pergunta Sim ou Não para cada ajuste de Ajustes, com o recomendado já marcado: um clique em «Otimizar tudo» e aplica-se, com cópia de segurança.",
    "Le mode simple demande Oui ou Non pour chaque réglage de Réglages, avec le recommandé déjà coché : un clic sur « Tout optimiser » et c'est appliqué, avec sauvegarde.",
    "Der einfache Modus fragt bei jeder Einstellung mit Ja oder Nein, das Empfohlene ist schon ausgewählt: ein Klick auf „Alles optimieren“ wendet es an, mit Sicherung."],
  "Juegos tiene «Tus juegos»: tus juegos de Steam, Epic y Xbox, y en cada uno «Gráfica potente» y «Pantalla completa clásica», con copia para deshacer. No toca archivos del juego ni su antitrampas.": [
    "Games now has \"Your games\": your Steam, Epic and Xbox games, each with \"High-performance GPU\" and \"Classic fullscreen\", with a backup to undo. It doesn't touch game files or their anti-cheat.",
    "Jogos tem «Seus jogos»: seus jogos da Steam, Epic e Xbox, e em cada um «Placa potente» e «Tela cheia clássica», com cópia para desfazer. Não toca em arquivos do jogo nem no antitrapaça.",
    "Jeux propose « Vos jeux » : vos jeux Steam, Epic et Xbox, chacun avec « GPU performante » et « Plein écran classique », avec une copie pour annuler. Aucun fichier du jeu ni son anti-triche n'est touché.",
    "Spiele hat jetzt „Deine Spiele“: deine Spiele von Steam, Epic und Xbox, jeweils mit „Leistungsstarke GPU“ und „Klassischer Vollbildmodus“, mit Sicherung zum Rückgängigmachen. Spieldateien und Anti-Cheat bleiben unberührt."],
  "El desplegable de resolución muestra solo la resolución, sin HD, Full HD ni 2K.": [
    "The resolution drop-down shows only the resolution, without HD, Full HD or 2K.",
    "A lista de resolução mostra só a resolução, sem HD, Full HD nem 2K.",
    "La liste des résolutions affiche seulement la résolution, sans HD, Full HD ni 2K.",
    "Die Auflösungsliste zeigt nur die Auflösung, ohne HD, Full HD oder 2K."],
  // sin mencionar la máquina virtual de pruebas en la versión pública
  "Vigia no la quita todavía: falta comprobar que quitarla no rompe nada de Windows.": [
    "Vigia doesn't remove it yet: it still has to be checked that removing it doesn't break anything in Windows.",
    "O Vigia ainda não a remove: falta verificar que removê-la não quebra nada do Windows.",
    "Vigia ne la retire pas encore : il reste à vérifier que la retirer ne casse rien dans Windows.",
    "Vigia entfernt sie noch nicht: Es muss erst geprüft werden, dass dabei nichts in Windows kaputtgeht."],
  "Vigia no lo ofrece todavía: falta comprobar que se deshace sin problemas.": [
    "Vigia doesn't offer it yet: it still has to be checked that it can be undone cleanly.",
    "O Vigia ainda não oferece isto: falta verificar que se desfaz sem problemas.",
    "Vigia ne le propose pas encore : il reste à vérifier qu'il s'annule sans problème.",
    "Vigia bietet das noch nicht an: Es muss erst geprüft werden, dass es sich sauber rückgängig machen lässt."],
  "Espacio libre": [
    "Free space",
    "Espaço livre",
    "Espace libre",
    "Freier Speicher"],
  "Optimizar unidades muestra el espacio libre de cada disco y lo marca si queda poco.": [
    "Optimize drives shows the free space on each drive and flags it when it's running low.",
    "Otimizar unidades mostra o espaço livre de cada disco e o destaca quando está acabando.",
    "Optimiser les lecteurs affiche l'espace libre de chaque disque et le signale quand il en reste peu.",
    "Laufwerke optimieren zeigt den freien Speicher jedes Laufwerks und markiert ihn, wenn er knapp wird."],
  // líneas de consola y del selftest que el traductor por palabras dejaba a medias
  "{0}: faltan datos o es solo para la máquina virtual de pruebas. No se cambió nada.": [
    "{0}: missing arguments or only allowed in the test virtual machine. Nothing was changed.",
    "{0}: faltam dados ou é só para a máquina virtual de testes. Nada foi alterado.",
    "{0} : données manquantes ou réservé à la machine virtuelle de test. Rien n'a été modifié.",
    "{0}: Angaben fehlen oder nur in der Test-VM erlaubt. Nichts wurde geändert."],
  "Windows 24H2+: calidad, RSSI y banda de la consulta en tiempo real": [
    "Windows 24H2+: quality, RSSI and band from the real-time query",
    "Windows 24H2+: qualidade, RSSI e banda da consulta em tempo real",
    "Windows 24H2+ : qualité, RSSI et bande de la requête en temps réel",
    "Windows 24H2+: Qualität, RSSI und Band aus der Echtzeitabfrage"],
  'Perfil EXPO/XMP': [
    'EXPO/XMP profile',
    'Perfil EXPO/XMP',
    'Profil EXPO/XMP',
    'EXPO/XMP-Profil'],
  'La RAM va con su perfil EXPO/XMP: la latencia la fija ese perfil y Windows no deja leerla. Mírala en la BIOS.': [
    'Your RAM runs on its EXPO/XMP profile: that profile sets the latency and Windows does not let apps read it. Check it in the BIOS.',
    'A RAM está usando o perfil EXPO/XMP: a latência é definida por esse perfil e o Windows não deixa lê-la. Veja na BIOS.',
    'La RAM tourne avec son profil EXPO/XMP : c\'est ce profil qui fixe la latence et Windows ne permet pas de la lire. Regardez dans le BIOS.',
    'Der RAM läuft mit seinem EXPO/XMP-Profil: Dieses Profil legt die Latenz fest und Windows lässt sie nicht auslesen. Schau im BIOS nach.'],
  '«Volver a como estaba» de los ajustes funciona otra vez: en 0.21.0 se negaba a restaurar las copias de Ajustes y del modo simple (decía que no podía hacerlo con seguridad y no cambiaba nada). Las copias que ya tienes de 0.21.0 sirven.': [
    '«Go back to how it was» works again for settings: in 0.21.0 it refused to restore Settings and simple mode backups (it said it could not do it safely and changed nothing). The backups you already have from 0.21.0 still work.',
    '«Voltar a como estava» volta a funcionar nos ajustes: na 0.21.0 recusava restaurar as cópias de Ajustes e do modo simples (dizia que não podia fazê-lo com segurança e não mudava nada). As cópias que já tens da 0.21.0 continuam a servir.',
    '« Revenir à l\'état d\'avant » fonctionne à nouveau pour les réglages : en 0.21.0, il refusait de restaurer les sauvegardes des Réglages et du mode simple (il disait ne pas pouvoir le faire en toute sécurité et ne changeait rien). Les sauvegardes que vous avez déjà de la 0.21.0 restent valables.',
    '«Zurück zum alten Zustand» funktioniert wieder für Einstellungen: In 0.21.0 wurden Sicherungen der Einstellungen und des einfachen Modus nicht wiederhergestellt (es hieß, das gehe nicht sicher, und nichts wurde geändert). Deine Sicherungen aus 0.21.0 funktionieren weiterhin.'],
};
const langs = ['en', 'pt', 'fr', 'de'];
for (const [i, lang] of langs.entries()) {
  const f = path.join(dir, `${lang}.json`);
  const raw = fs.readFileSync(f, 'utf8');
  const bom = raw.charCodeAt(0) === 0xfeff;
  const d = JSON.parse(bom ? raw.slice(1) : raw);
  let added = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw new Error(`faltan idiomas: ${es}`);
    if (!(es in d)) { d[es] = tr[i]; added++; }
  }
  delete d['Primero hay que probarlo en la máquina virtual.'];   // ya no sale en la interfaz
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + JSON.stringify(d));
  console.log(`${lang}: +${added}`);
}
