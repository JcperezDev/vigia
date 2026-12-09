// Red y protección del procesador (en/pt/fr/de). Uso: node tools/i18n-add-red.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
 "Nuevo: pestaña Red. Mide de verdad tu conexión (espera, variación y paquetes perdidos hasta el router y hasta internet), dice si el problema es el Wi‑Fi, el cable o tu proveedor, y prueba qué DNS responde más rápido desde tu casa. Cambiar el DNS guarda el de antes y se vuelve con un botón. No promete menos ping.": ["New: Network tab. It actually measures your connection (wait, variation and lost packets to the router and to the internet), tells you whether the problem is the Wi‑Fi, the cable or your provider, and tests which DNS answers fastest from your home. Changing DNS saves the old one and one button puts it back. It doesn't promise lower ping.", "Novo: aba Rede. Mede de verdade a sua conexão (espera, variação e pacotes perdidos até o roteador e até a internet), diz se o problema é o Wi‑Fi, o cabo ou o seu provedor, e testa qual DNS responde mais rápido da sua casa. Mudar o DNS guarda o anterior e um botão o traz de volta. Não promete ping menor.", "Nouveau : onglet Réseau. Il mesure vraiment votre connexion (attente, variation et paquets perdus jusqu'au routeur et jusqu'à internet), indique si le problème vient du Wi‑Fi, du câble ou de votre fournisseur, et teste quel DNS répond le plus vite depuis chez vous. Changer de DNS garde l'ancien, et un bouton le remet. Aucune promesse de ping plus bas.", "Neu: Reiter Netzwerk. Misst deine Verbindung wirklich (Wartezeit, Schwankung und verlorene Pakete bis zum Router und ins Internet), sagt, ob es am WLAN, am Kabel oder am Anbieter liegt, und testet, welcher DNS bei dir zu Hause am schnellsten antwortet. Beim DNS-Wechsel wird der alte gespeichert, ein Knopf stellt ihn wieder her. Kein Versprechen von weniger Ping."],
 "Seguridad de Windows avisa si otro programa apagó la protección del procesador (Spectre/Meltdown). Con un botón Vigia la vuelve a encender, guardando copia; hace falta reiniciar.": ["Windows Security warns you if another program turned off processor protection (Spectre/Meltdown). With one button Vigia turns it back on, keeping a backup; a restart is needed.", "Segurança do Windows avisa se outro programa desligou a proteção do processador (Spectre/Meltdown). Com um botão o Vigia a liga de novo, guardando cópia; é preciso reiniciar.", "Sécurité Windows vous prévient si un autre programme a coupé la protection du processeur (Spectre/Meltdown). D'un bouton, Vigia la réactive en gardant une copie ; un redémarrage est nécessaire.", "Windows-Sicherheit warnt, wenn ein anderes Programm den Prozessorschutz (Spectre/Meltdown) abgeschaltet hat. Mit einem Knopf schaltet Vigia ihn wieder ein, mit Sicherung; ein Neustart ist nötig."],
 "¿Seguro? Cambiar": [
  "Sure? Change",
  "Tem certeza? Mudar",
  "Sûr ? Modifier",
  "Sicher? Ändern"
 ],
 "¿Seguro? Cambiar DNS": [
  "Sure? Change DNS",
  "Tem certeza? Mudar DNS",
  "Sûr ? Changer de DNS",
  "Sicher? DNS ändern"
 ],
 "¿Seguro? Encender": [
  "Sure? Turn on",
  "Tem certeza? Ligar",
  "Sûr ? Activer",
  "Sicher? Einschalten"
 ],
 "(del router)": [
  "(from the router)",
  "(do roteador)",
  "(du routeur)",
  "(vom Router)"
 ],
 "(puesto a mano)": [
  "(set by hand)",
  "(definido à mão)",
  "(défini à la main)",
  "(von Hand gesetzt)"
 ],
 "{0} (el tuyo)": [
  "{0} (yours)",
  "{0} (o seu)",
  "{0} (le vôtre)",
  "{0} (deiner)"
 ],
 "{0} pings a cada sitio. «Variación» es lo que cambia la espera de un ping al siguiente (jitter).": [
  "{0} pings to each place. \"Variation\" is how much the wait changes from one ping to the next (jitter).",
  "{0} pings para cada lugar. «Variação» é o quanto a espera muda de um ping para o seguinte (jitter).",
  "{0} pings vers chaque destination. « Variation » indique de combien l'attente change d'un ping au suivant (gigue).",
  "{0} Pings an jedes Ziel. „Schwankung“ ist, wie stark sich die Wartezeit von einem Ping zum nächsten ändert (Jitter)."
 ],
 "{0} respondió más rápido desde tu conexión. Un DNS más rápido acelera abrir webs y conectar, no baja el ping de la partida.": [
  "{0} answered fastest from your connection. A faster DNS speeds up opening websites and connecting; it doesn't lower your in-game ping.",
  "{0} respondeu mais rápido na sua conexão. Um DNS mais rápido acelera abrir sites e conectar; não baixa o ping da partida.",
  "{0} a répondu le plus vite depuis votre connexion. Un DNS plus rapide accélère l'ouverture des sites et la connexion ; il ne baisse pas le ping en partie.",
  "{0} hat über deine Verbindung am schnellsten geantwortet. Ein schnellerer DNS beschleunigt das Öffnen von Webseiten und den Verbindungsaufbau, senkt aber nicht den Ping im Spiel."
 ],
 "Activada, como viene en Windows.": [
  "On, as Windows ships it.",
  "Ativada, como vem no Windows.",
  "Activée, comme Windows la livre.",
  "Aktiv, wie Windows es ausliefert."
 ],
 "adaptador no válido": [
  "invalid adapter",
  "adaptador inválido",
  "adaptateur non valide",
  "ungültiger Adapter"
 ],
 "Ajuste «Nagle» (TcpAckFrequency/TCPNoDelay)": [
  "\"Nagle\" tweak (TcpAckFrequency/TCPNoDelay)",
  "Ajuste «Nagle» (TcpAckFrequency/TCPNoDelay)",
  "Réglage « Nagle » (TcpAckFrequency/TCPNoDelay)",
  "„Nagle“-Anpassung (TcpAckFrequency/TCPNoDelay)"
 ],
 "Ajuste automático de TCP": [
  "TCP auto-tuning",
  "Ajuste automático do TCP",
  "Réglage automatique TCP",
  "TCP-Autotuning"
 ],
 "Ajustes de red": [
  "Network settings",
  "Ajustes de rede",
  "Réglages réseau",
  "Netzwerkeinstellungen"
 ],
 "Apagada: otro programa la desactivó. Sin ella, un programa malicioso puede leer memoria de otros programas, contraseñas incluidas. Apagarla casi no cambia los FPS. Vigia puede volver a encenderla (guarda copia y pide reiniciar).": [
  "Off: another program turned it off. Without it, a malicious program can read other programs' memory, passwords included. Turning it off barely changes FPS. Vigia can turn it back on (it saves a backup and asks you to restart).",
  "Desligada: outro programa a desativou. Sem ela, um programa malicioso pode ler a memória de outros programas, senhas incluídas. Desligá-la quase não muda os FPS. O Vigia pode ligá-la de novo (guarda cópia e pede para reiniciar).",
  "Désactivée : un autre programme l'a coupée. Sans elle, un programme malveillant peut lire la mémoire d'autres programmes, mots de passe compris. La couper ne change presque rien aux FPS. Vigia peut la réactiver (il garde une copie et demande de redémarrer).",
  "Aus: Ein anderes Programm hat ihn abgeschaltet. Ohne ihn kann ein Schadprogramm den Speicher anderer Programme lesen, Passwörter eingeschlossen. Abschalten bringt kaum FPS. Vigia kann ihn wieder einschalten (mit Sicherung, danach Neustart)."
 ],
 "Apagado por otro programa. No baja el ping y Microsoft recomienda no apagarlo: algunas funciones de Xbox, VPN y redes nuevas fallan sin él.": [
  "Turned off by another program. It doesn't lower ping, and Microsoft recommends keeping it on: some Xbox features, VPNs and newer networks fail without it.",
  "Desligado por outro programa. Não baixa o ping e a Microsoft recomenda não desligá-lo: algumas funções do Xbox, VPNs e redes novas falham sem ele.",
  "Désactivé par un autre programme. Il ne baisse pas le ping et Microsoft recommande de le garder : certaines fonctions Xbox, VPN et réseaux récents échouent sans lui.",
  "Von einem anderen Programm abgeschaltet. Senkt den Ping nicht, und Microsoft rät davon ab: Manche Xbox-Funktionen, VPNs und neuere Netze funktionieren ohne IPv6 nicht."
 ],
 "Cable": [
  "Cable",
  "Cabo",
  "Câble",
  "Kabel"
 ],
 "Como viene en Windows.": [
  "As Windows ships it.",
  "Como vem no Windows.",
  "Comme Windows le livre.",
  "Wie Windows es ausliefert."
 ],
 "Conecta el cable o el Wi‑Fi y vuelve a medir.": [
  "Plug in the cable or connect Wi‑Fi and measure again.",
  "Conecte o cabo ou o Wi‑Fi e meça de novo.",
  "Branchez le câble ou le Wi‑Fi et mesurez à nouveau.",
  "Schließ das Kabel an oder verbinde das WLAN und miss erneut."
 ],
 "conexión": [
  "connection",
  "conexão",
  "connexion",
  "Verbindung"
 ],
 "Conexión": [
  "Connection",
  "Conexão",
  "Connexion",
  "Verbindung"
 ],
 "Conexión estable": [
  "Stable connection",
  "Conexão estável",
  "Connexion stable",
  "Stabile Verbindung"
 ],
 "Dejarlo como viene en Windows": [
  "Set it back to the Windows default",
  "Deixar como vem no Windows",
  "Remettre comme Windows le livre",
  "Auf Windows-Standard zurücksetzen"
 ],
 "Descargas de Windows Update entre equipos": [
  "Windows Update sharing between PCs",
  "Downloads do Windows Update entre PCs",
  "Partage de Windows Update entre PC",
  "Windows-Update-Übermittlung zwischen PCs"
 ],
 "Dirección": [
  "Address",
  "Endereço",
  "Adresse",
  "Adresse"
 ],
 "dirección no válida": [
  "invalid address",
  "endereço inválido",
  "adresse non valide",
  "ungültige Adresse"
 ],
 "El de tu proveedor": [
  "Your provider's",
  "O do seu provedor",
  "Celui de votre fournisseur",
  "Der deines Anbieters"
 ],
 "El de tu router": [
  "Your router's",
  "O do seu roteador",
  "Celui de votre routeur",
  "Der deines Routers"
 ],
 "El router sí responde: el corte está en el router o en tu proveedor.": [
  "The router does answer: the cut is in the router or at your provider.",
  "O roteador responde: o corte está no roteador ou no seu provedor.",
  "Le routeur répond : la coupure est dans le routeur ou chez votre fournisseur.",
  "Der Router antwortet: Die Unterbrechung liegt am Router oder bei deinem Anbieter."
 ],
 "Encender IPv6": [
  "Turn on IPv6",
  "Ligar o IPv6",
  "Activer IPv6",
  "IPv6 einschalten"
 ],
 "Encender la protección del procesador": [
  "Turn on processor protection",
  "Ligar a proteção do processador",
  "Activer la protection du processeur",
  "Prozessorschutz einschalten"
 ],
 "Entre tu PC y el router la conexión se corta o varía, y por cable eso no debería pasar: revisa el cable y el puerto.": [
  "Between your PC and the router the connection drops or varies, and over cable that shouldn't happen: check the cable and the port.",
  "Entre o seu PC e o roteador a conexão cai ou varia, e por cabo isso não deveria acontecer: verifique o cabo e a porta.",
  "Entre votre PC et le routeur, la connexion coupe ou varie, et en filaire cela ne devrait pas arriver : vérifiez le câble et le port.",
  "Zwischen PC und Router bricht die Verbindung ab oder schwankt, und per Kabel sollte das nicht passieren: Prüfe Kabel und Anschluss."
 ],
 "Entre tu PC y el router la conexión se corta o varía: es el Wi‑Fi. Con cable o en 5 GHz suele desaparecer.": [
  "Between your PC and the router the connection drops or varies: it's the Wi‑Fi. With a cable or on 5 GHz it usually goes away.",
  "Entre o seu PC e o roteador a conexão cai ou varia: é o Wi‑Fi. Com cabo ou em 5 GHz costuma sumir.",
  "Entre votre PC et le routeur, la connexion coupe ou varie : c'est le Wi‑Fi. En filaire ou en 5 GHz, cela disparaît souvent.",
  "Zwischen PC und Router bricht die Verbindung ab oder schwankt: Es liegt am WLAN. Mit Kabel oder auf 5 GHz verschwindet das meist."
 ],
 "esa copia de IPv6 no es de Vigia": [
  "that IPv6 backup isn't from Vigia",
  "essa cópia do IPv6 não é do Vigia",
  "cette copie IPv6 ne vient pas de Vigia",
  "diese IPv6-Sicherung stammt nicht von Vigia"
 ],
 "esa copia de red no es de Vigia": [
  "that network backup isn't from Vigia",
  "essa cópia de rede não é do Vigia",
  "cette copie réseau ne vient pas de Vigia",
  "diese Netzwerksicherung stammt nicht von Vigia"
 ],
 "Ese ajuste no está en la lista.": [
  "That setting isn't on the list.",
  "Esse ajuste não está na lista.",
  "Ce réglage n'est pas dans la liste.",
  "Diese Einstellung steht nicht auf der Liste."
 ],
 "Ese DNS no está en la lista.": [
  "That DNS isn't on the list.",
  "Esse DNS não está na lista.",
  "Ce DNS n'est pas dans la liste.",
  "Dieser DNS steht nicht auf der Liste."
 ],
 "Está en «{0}»: otro programa lo cambió y frena las descargas grandes (juegos, actualizaciones). Lo normal es «normal».": [
  "It's set to \"{0}\": another program changed it and it slows big downloads (games, updates). It should be \"normal\".",
  "Está em «{0}»: outro programa mudou e isso freia downloads grandes (jogos, atualizações). O normal é «normal».",
  "Il est sur « {0} » : un autre programme l'a changé et cela freine les gros téléchargements (jeux, mises à jour). La valeur normale est « normal ».",
  "Steht auf „{0}“: Ein anderes Programm hat es geändert, und das bremst große Downloads (Spiele, Updates). Richtig ist „normal“."
 ],
 "Fallos": [
  "Failures",
  "Falhas",
  "Échecs",
  "Fehler"
 ],
 "Hasta el router": [
  "To the router",
  "Até o roteador",
  "Jusqu'au routeur",
  "Bis zum Router"
 ],
 "Hasta el router va bien; los cortes o la variación vienen después (router, proveedor o alguien descargando en casa).": [
  "Up to the router it's fine; the drops or variation come after (router, provider or someone downloading at home).",
  "Até o roteador vai bem; os cortes ou a variação vêm depois (roteador, provedor ou alguém baixando em casa).",
  "Jusqu'au routeur tout va bien ; les coupures ou la variation viennent après (routeur, fournisseur ou quelqu'un qui télécharge à la maison).",
  "Bis zum Router ist alles gut; Abbrüche oder Schwankungen kommen danach (Router, Anbieter oder jemand lädt zu Hause herunter)."
 ],
 "Hasta internet ({0})": [
  "To the internet ({0})",
  "Até a internet ({0})",
  "Jusqu'à internet ({0})",
  "Bis ins Internet ({0})"
 ],
 "Hay {0} {1} de otro programa ({2}). En casa casi ningún router las respeta; Vigia no las toca.": [
  "There are {0} {1} from another program ({2}). At home almost no router honours them; Vigia leaves them alone.",
  "Há {0} {1} de outro programa ({2}). Em casa quase nenhum roteador as respeita; o Vigia não mexe nelas.",
  "Il y a {0} {1} d'un autre programme ({2}). À la maison, presque aucun routeur ne les respecte ; Vigia n'y touche pas.",
  "Es gibt {0} {1} von einem anderen Programm ({2}). Zu Hause beachtet sie kaum ein Router; Vigia lässt sie in Ruhe."
 ],
 "La conexión de entonces no está activa ahora. Conéctala y vuelve a intentarlo.": [
  "The connection from back then isn't active now. Connect it and try again.",
  "A conexão daquela vez não está ativa agora. Conecte-a e tente de novo.",
  "La connexion de l'époque n'est pas active. Connectez-la et réessayez.",
  "Die damalige Verbindung ist gerade nicht aktiv. Verbinde sie und versuch es noch mal."
 ],
 "La conexión varía después del router": [
  "The connection varies after the router",
  "A conexão varia depois do roteador",
  "La connexion varie après le routeur",
  "Die Verbindung schwankt nach dem Router"
 ],
 "Leyendo la red…": [
  "Reading the network…",
  "Lendo a rede…",
  "Lecture du réseau…",
  "Netzwerk wird gelesen…"
 ],
 "Límite de red multimedia": [
  "Multimedia network limit",
  "Limite de rede multimídia",
  "Limite réseau multimédia",
  "Multimedia-Netzwerkgrenze"
 ],
 "Listo: ahora usas {0}.": [
  "Done: you're now using {0}.",
  "Pronto: agora você usa {0}.",
  "C'est fait : vous utilisez maintenant {0}.",
  "Fertig: Du nutzt jetzt {0}."
 ],
 "Listo: el DNS vuelve a darlo tu router.": [
  "Done: your router gives the DNS again.",
  "Pronto: o DNS volta a vir do seu roteador.",
  "C'est fait : le DNS revient à celui du routeur.",
  "Fertig: Der DNS kommt wieder vom Router."
 ],
 "Listo: quitado. Se nota al reconectar la red o al reiniciar. En Copias está para volver atrás.": [
  "Done: removed. It takes effect when the network reconnects or after a restart. Backups has it if you want to go back.",
  "Pronto: removido. Vale ao reconectar a rede ou reiniciar. Em Cópias está para voltar atrás.",
  "C'est fait : retiré. Effectif à la reconnexion du réseau ou au redémarrage. Copies permet de revenir en arrière.",
  "Fertig: entfernt. Wirkt nach dem Neuverbinden oder Neustart. Unter Sicherungen kannst du es rückgängig machen."
 ],
 "Listo: vuelve a «normal» (estaba en «{0}»).": [
  "Done: back to \"normal\" (it was \"{0}\").",
  "Pronto: volta a «normal» (estava em «{0}»).",
  "C'est fait : retour à « normal » (c'était « {0} »).",
  "Fertig: wieder „normal“ (war „{0}“)."
 ],
 "Listo: vuelves a tener los DNS que tenías puestos.": [
  "Done: you have the DNS you had set before.",
  "Pronto: você volta a ter os DNS que tinha definido.",
  "C'est fait : vous retrouvez les DNS que vous aviez définis.",
  "Fertig: Du hast wieder die DNS, die du eingestellt hattest."
 ],
 "Listo. Reinicia el PC para que IPv6 vuelva. En Copias está «Encender IPv6» por si quieres volver atrás.": [
  "Done. Restart the PC to bring IPv6 back. Backups has \"Turn on IPv6\" if you want to go back.",
  "Pronto. Reinicie o PC para o IPv6 voltar. Em Cópias está «Ligar o IPv6» caso queira voltar atrás.",
  "C'est fait. Redémarrez le PC pour que IPv6 revienne. Copies contient « Activer IPv6 » pour revenir en arrière.",
  "Fertig. Starte den PC neu, damit IPv6 zurückkommt. Unter Sicherungen steht „IPv6 einschalten“, falls du zurückwillst."
 ],
 "Listo. Reinicia el PC para que vuelva a funcionar. Si algo va mal, en Copias está «Encender la protección del procesador» para volver atrás.": [
  "Done. Restart the PC for it to work again. If anything goes wrong, Backups has \"Turn on processor protection\" to go back.",
  "Pronto. Reinicie o PC para voltar a funcionar. Se algo der errado, em Cópias está «Ligar a proteção do processador» para voltar atrás.",
  "C'est fait. Redémarrez le PC pour qu'elle refonctionne. En cas de souci, Copies contient « Activer la protection du processeur » pour revenir en arrière.",
  "Fertig. Starte den PC neu, damit er wieder wirkt. Falls etwas nicht passt, steht unter Sicherungen „Prozessorschutz einschalten“ zum Zurücksetzen."
 ],
 "Lo que otros programas suelen cambiar. Vigia solo los devuelve a como vienen en Windows, guardando copia.": [
  "What other programs often change. Vigia only sets them back to the Windows defaults, keeping a backup.",
  "O que outros programas costumam mudar. O Vigia só os devolve ao padrão do Windows, guardando cópia.",
  "Ce que d'autres programmes modifient souvent. Vigia se contente de les remettre comme Windows les livre, en gardant une copie.",
  "Was andere Programme oft ändern. Vigia setzt sie nur auf den Windows-Standard zurück, mit Sicherung."
 ],
 "Medido de verdad: cuánto tarda y cuánto varía tu conexión, y qué DNS responde más rápido desde aquí.": [
  "Actually measured: how long your connection takes and how much it varies, and which DNS answers fastest from here.",
  "Medido de verdade: quanto a sua conexão demora e varia, e qual DNS responde mais rápido daqui.",
  "Vraiment mesuré : le temps de réponse de votre connexion, sa variation, et quel DNS répond le plus vite d'ici.",
  "Wirklich gemessen: wie lange deine Verbindung braucht, wie stark sie schwankt und welcher DNS von hier am schnellsten antwortet."
 ],
 "Medir conexión": [
  "Measure connection",
  "Medir conexão",
  "Mesurer la connexion",
  "Verbindung messen"
 ],
 "Mide cuánto tarda cada DNS en contestar desde tu conexión. Solo acelera abrir webs y conectar; no baja el ping de la partida.": [
  "Measures how long each DNS takes to answer from your connection. It only speeds up opening websites and connecting; it doesn't lower in-game ping.",
  "Mede quanto cada DNS demora para responder na sua conexão. Só acelera abrir sites e conectar; não baixa o ping da partida.",
  "Mesure le temps de réponse de chaque DNS depuis votre connexion. Cela n'accélère que l'ouverture des sites et la connexion ; le ping en partie ne baisse pas.",
  "Misst, wie schnell jeder DNS über deine Verbindung antwortet. Beschleunigt nur das Öffnen von Webseiten und den Verbindungsaufbau, nicht den Ping im Spiel."
 ],
 "Midiendo… (unos 5 s)": [
  "Measuring… (about 5 s)",
  "Medindo… (uns 5 s)",
  "Mesure… (environ 5 s)",
  "Messe… (etwa 5 s)"
 ],
 "muy limitado": [
  "highly restricted",
  "muito limitado",
  "très limité",
  "stark eingeschränkt"
 ],
 "Ni el router responde: revisa el cable o el Wi‑Fi.": [
  "Not even the router answers: check the cable or the Wi‑Fi.",
  "Nem o roteador responde: verifique o cabo ou o Wi‑Fi.",
  "Même le routeur ne répond pas : vérifiez le câble ou le Wi‑Fi.",
  "Nicht einmal der Router antwortet: Prüfe Kabel oder WLAN."
 ],
 "Ningún DNS respondió bien desde aquí.": [
  "No DNS answered properly from here.",
  "Nenhum DNS respondeu bem daqui.",
  "Aucun DNS n'a bien répondu d'ici.",
  "Kein DNS hat von hier richtig geantwortet."
 ],
 "No hay ningún cable ni Wi‑Fi conectado a internet.": [
  "No cable or Wi‑Fi is connected to the internet.",
  "Não há cabo nem Wi‑Fi conectado à internet.",
  "Aucun câble ni Wi‑Fi n'est connecté à internet.",
  "Weder Kabel noch WLAN ist mit dem Internet verbunden."
 ],
 "No hay ninguna conexión activa": [
  "No active connection",
  "Nenhuma conexão ativa",
  "Aucune connexion active",
  "Keine aktive Verbindung"
 ],
 "No hay ninguna conexión activa.": [
  "No active connection.",
  "Nenhuma conexão ativa.",
  "Aucune connexion active.",
  "Keine aktive Verbindung."
 ],
 "No hay respuesta de internet": [
  "No answer from the internet",
  "Sem resposta da internet",
  "Pas de réponse d'internet",
  "Keine Antwort aus dem Internet"
 ],
 "No hay un DNS anterior guardado.": [
  "No previous DNS is saved.",
  "Não há DNS anterior guardado.",
  "Aucun DNS précédent n'est enregistré.",
  "Es ist kein vorheriger DNS gespeichert."
 ],
 "No se pudo cambiar:": [
  "Couldn't change it:",
  "Não foi possível mudar:",
  "Impossible de modifier :",
  "Konnte nicht geändert werden:"
 ],
 "No se pudo guardar el DNS de antes, así que no se cambió nada.": [
  "Couldn't save the previous DNS, so nothing was changed.",
  "Não foi possível guardar o DNS anterior, então nada foi mudado.",
  "Impossible d'enregistrer le DNS précédent, donc rien n'a été modifié.",
  "Der vorherige DNS konnte nicht gespeichert werden, deshalb wurde nichts geändert."
 ],
 "Normal": [
  "Typical",
  "Normal",
  "Habituel",
  "Normal"
 ],
 "Normal, como viene en Windows.": [
  "Normal, as Windows ships it.",
  "Normal, como vem no Windows.",
  "Normal, comme Windows le livre.",
  "Normal, wie Windows es ausliefert."
 ],
 "Otra": [
  "Other",
  "Outra",
  "Autre",
  "Andere"
 ],
 "Otro programa lo cambió. No hace daño y su efecto en el ping no está demostrado; Vigia no lo toca.": [
  "Another program changed it. It does no harm and its effect on ping isn't proven; Vigia leaves it alone.",
  "Outro programa mudou. Não faz mal e o efeito no ping não está comprovado; o Vigia não mexe.",
  "Un autre programme l'a changé. Sans danger, et son effet sur le ping n'est pas prouvé ; Vigia n'y touche pas.",
  "Ein anderes Programm hat es geändert. Schadet nicht, und die Wirkung auf den Ping ist nicht belegt; Vigia lässt es in Ruhe."
 ],
 "Otro programa lo puso en {0} {1}. No hace daño, pero casi no cambia nada: los juegos usan UDP. Puedes dejarlo o quitarlo.": [
  "Another program set it on {0} {1}. It does no harm, but it barely changes anything: games use UDP. You can keep it or remove it.",
  "Outro programa o colocou em {0} {1}. Não faz mal, mas quase não muda nada: os jogos usam UDP. Pode deixar ou remover.",
  "Un autre programme l'a mis sur {0} {1}. Sans danger, mais cela ne change presque rien : les jeux utilisent UDP. Vous pouvez le garder ou le retirer.",
  "Ein anderes Programm hat es bei {0} {1} gesetzt. Schadet nicht, bringt aber kaum etwas: Spiele nutzen UDP. Du kannst es lassen oder entfernen."
 ],
 "Peor 5 %": [
  "Worst 5%",
  "Pior 5 %",
  "Pires 5 %",
  "Schlechteste 5 %"
 ],
 "Perdidos": [
  "Lost",
  "Perdidos",
  "Perdus",
  "Verloren"
 ],
 "Prioridad de tráfico (QoS)": [
  "Traffic priority (QoS)",
  "Prioridade de tráfego (QoS)",
  "Priorité du trafic (QoS)",
  "Datenverkehrspriorität (QoS)"
 ],
 "Probando… (unos 10 s)": [
  "Testing… (about 10 s)",
  "Testando… (uns 10 s)",
  "Test… (environ 10 s)",
  "Teste… (etwa 10 s)"
 ],
 "Probar DNS": [
  "Test DNS",
  "Testar DNS",
  "Tester les DNS",
  "DNS testen"
 ],
 "Protección del procesador": [
  "Processor protection",
  "Proteção do processador",
  "Protection du processeur",
  "Prozessorschutz"
 ],
 "Protección del procesador (máscara)": [
  "Processor protection (mask)",
  "Proteção do processador (máscara)",
  "Protection du processeur (masque)",
  "Prozessorschutz (Maske)"
 ],
 "Protección del procesador (Spectre/Meltdown)": [
  "Processor protection (Spectre/Meltdown)",
  "Proteção do processador (Spectre/Meltdown)",
  "Protection du processeur (Spectre/Meltdown)",
  "Prozessorschutz (Spectre/Meltdown)"
 ],
 "Quitar el ajuste Nagle": [
  "Remove the Nagle tweak",
  "Remover o ajuste Nagle",
  "Retirer le réglage Nagle",
  "Nagle-Anpassung entfernen"
 ],
 "Quitarlo": [
  "Remove it",
  "Remover",
  "Le retirer",
  "Entfernen"
 ],
 "Respuesta": [
  "Answer time",
  "Resposta",
  "Réponse",
  "Antwortzeit"
 ],
 "Router": [
  "Router",
  "Roteador",
  "Routeur",
  "Router"
 ],
 "Se mandó el cambio pero Windows sigue mostrando el DNS anterior. Prueba a desconectar y conectar la red.": [
  "The change was sent but Windows still shows the old DNS. Try disconnecting and reconnecting the network.",
  "A mudança foi enviada, mas o Windows ainda mostra o DNS anterior. Tente desconectar e conectar a rede.",
  "Le changement a été envoyé mais Windows affiche encore l'ancien DNS. Essayez de déconnecter puis reconnecter le réseau.",
  "Die Änderung wurde gesendet, aber Windows zeigt noch den alten DNS. Trenne das Netzwerk und verbinde es neu."
 ],
 "Sin conexión": [
  "No connection",
  "Sem conexão",
  "Pas de connexion",
  "Keine Verbindung"
 ],
 "Sin cortes, pero la espera hasta internet es alta: depende de tu proveedor y de lo lejos que esté el servidor.": [
  "No drops, but the wait to the internet is high: it depends on your provider and how far the server is.",
  "Sem cortes, mas a espera até a internet é alta: depende do seu provedor e da distância do servidor.",
  "Pas de coupures, mais l'attente jusqu'à internet est élevée : cela dépend de votre fournisseur et de la distance du serveur.",
  "Keine Abbrüche, aber die Wartezeit ins Internet ist hoch: Das hängt von deinem Anbieter und der Entfernung zum Server ab."
 ],
 "Sin tocar, como viene en Windows.": [
  "Untouched, as Windows ships it.",
  "Sem mexer, como vem no Windows.",
  "Intact, comme Windows le livre.",
  "Unverändert, wie Windows es ausliefert."
 ],
 "Solo se lee. Los botones abren la página de Windows donde se cambian; la protección del procesador la puede volver a encender Vigia, con copia.": [
  "Read only. The buttons open the Windows page where they're changed; Vigia can turn processor protection back on, with a backup.",
  "Só leitura. Os botões abrem a página do Windows onde se mudam; a proteção do processador o Vigia pode ligar de novo, com cópia.",
  "Lecture seule. Les boutons ouvrent la page Windows où on les modifie ; Vigia peut réactiver la protection du processeur, avec une copie.",
  "Nur Lesen. Die Knöpfe öffnen die Windows-Seite, auf der man es ändert; den Prozessorschutz kann Vigia mit Sicherung wieder einschalten."
 ],
 "tardó demasiado": [
  "took too long",
  "demorou demais",
  "trop long",
  "hat zu lange gedauert"
 ],
 "Tarjeta": [
  "Adapter",
  "Placa",
  "Carte",
  "Adapter"
 ],
 "Tienes un DNS propio en tu red (por ejemplo un bloqueador de anuncios). Vigia no recomienda cambiarlo.": [
  "You have your own DNS on your network (an ad blocker, for example). Vigia doesn't recommend changing it.",
  "Você tem um DNS próprio na sua rede (por exemplo, um bloqueador de anúncios). O Vigia não recomenda mudá-lo.",
  "Vous avez votre propre DNS sur le réseau (un bloqueur de pubs, par exemple). Vigia ne recommande pas de le changer.",
  "Du hast einen eigenen DNS im Netz (zum Beispiel einen Werbeblocker). Vigia empfiehlt nicht, ihn zu ändern."
 ],
 "Tienes un DNS propio en tu red; Vigia no lo cambia.": [
  "You have your own DNS on your network; Vigia won't change it.",
  "Você tem um DNS próprio na sua rede; o Vigia não o muda.",
  "Vous avez votre propre DNS sur le réseau ; Vigia ne le change pas.",
  "Du hast einen eigenen DNS im Netz; Vigia ändert ihn nicht."
 ],
 "Tu conexión": [
  "Your connection",
  "Sua conexão",
  "Votre connexion",
  "Deine Verbindung"
 ],
 "Tu DNS ya responde casi igual de rápido que el mejor. No hace falta cambiarlo.": [
  "Your DNS already answers almost as fast as the best one. No need to change it.",
  "Seu DNS já responde quase tão rápido quanto o melhor. Não precisa mudar.",
  "Votre DNS répond déjà presque aussi vite que le meilleur. Inutile de le changer.",
  "Dein DNS antwortet schon fast so schnell wie der beste. Kein Wechsel nötig."
 ],
 "Tu red de casa da tirones": [
  "Your home network stutters",
  "Sua rede de casa dá trancos",
  "Votre réseau domestique a des à-coups",
  "Dein Heimnetz ruckelt"
 ],
 "Tu red también da DNS por IPv6; Windows puede seguir usándolos para algunas webs.": [
  "Your network also hands out IPv6 DNS; Windows may keep using them for some websites.",
  "Sua rede também fornece DNS por IPv6; o Windows pode continuar usando-os para alguns sites.",
  "Votre réseau fournit aussi des DNS IPv6 ; Windows peut continuer à les utiliser pour certains sites.",
  "Dein Netz verteilt auch IPv6-DNS; Windows kann sie für manche Webseiten weiter nutzen."
 ],
 "Una directiva apaga que Windows comparta actualizaciones con otros PC. Está bien así; por eso Configuración dice «administrado por tu organización».": [
  "A policy stops Windows from sharing updates with other PCs. That's fine; it's why Settings says \"managed by your organization\".",
  "Uma diretiva impede o Windows de compartilhar atualizações com outros PCs. Está tudo bem; por isso Configurações diz «gerenciado pela sua organização».",
  "Une stratégie empêche Windows de partager les mises à jour avec d'autres PC. C'est très bien ; c'est pour cela que Paramètres indique « géré par votre organisation ».",
  "Eine Richtlinie verhindert, dass Windows Updates mit anderen PCs teilt. Das ist in Ordnung; deshalb steht in den Einstellungen „von deiner Organisation verwaltet“."
 ],
 "Una directiva fija cómo comparte Windows las actualizaciones.": [
  "A policy sets how Windows shares updates.",
  "Uma diretiva define como o Windows compartilha atualizações.",
  "Une stratégie fixe comment Windows partage les mises à jour.",
  "Eine Richtlinie legt fest, wie Windows Updates teilt."
 ],
 "Usar este": [
  "Use this one",
  "Usar este",
  "Utiliser celui-ci",
  "Diesen nutzen"
 ],
 "Variación": [
  "Variation",
  "Variação",
  "Variation",
  "Schwankung"
 ],
 "Volver a encenderla": [
  "Turn it back on",
  "Ligar de novo",
  "La réactiver",
  "Wieder einschalten"
 ],
 "Volver al DNS de antes": [
  "Back to the previous DNS",
  "Voltar ao DNS anterior",
  "Revenir au DNS d'avant",
  "Zurück zum vorherigen DNS"
 ],
 "Wi‑Fi": [
  "Wi‑Fi",
  "Wi‑Fi",
  "Wi‑Fi",
  "WLAN"
 ],
 "Windows no dejó cambiarlo:": [
  "Windows didn't allow the change:",
  "O Windows não deixou mudar:",
  "Windows n'a pas permis le changement :",
  "Windows hat die Änderung nicht zugelassen:"
 ],
 "Windows no dejó hacer el cambio:": [
  "Windows didn't allow the change:",
  "O Windows não deixou fazer a mudança:",
  "Windows n'a pas permis le changement :",
  "Windows hat die Änderung nicht zugelassen:"
 ],
 "Ya estaba como viene en Windows.": [
  "It was already as Windows ships it.",
  "Já estava como vem no Windows.",
  "C'était déjà comme Windows le livre.",
  "War schon wie von Windows ausgeliefert."
 ],
 "Ya estaba encendida.": [
  "It was already on.",
  "Já estava ligada.",
  "Elle était déjà activée.",
  "War schon eingeschaltet."
 ],
 "Ya estaba normal.": [
  "It was already normal.",
  "Já estava normal.",
  "C'était déjà normal.",
  "War schon normal."
 ]
};
const SAME = ["· {0} Mb/s", "Cloudflare", "Google", "Nagle", "Internet", "Hyper-V|Virtual|VMware|VirtualBox|VPN|TAP-|WireGuard|Tailscale|ZeroTier|Radmin|Hamachi|NordLynx|Wintun|OpenVPN|Loopback|Bluetooth|WAN Miniport|Npcap|Tunnel|Pseudo"];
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
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + JSON.stringify(d));
  console.log(`${lang}: +${added}`);
}
// textos iguales en todos los idiomas (nombres y patrones)
{
  const f = path.join(dir, 'same.json');
  const raw = fs.readFileSync(f, 'utf8');
  const bom = raw.charCodeAt(0) === 0xfeff;
  const crlf = raw.includes('\r\n');
  const d = JSON.parse(bom ? raw.slice(1) : raw);
  const add = SAME.filter((s) => !d.includes(s));
  d.push(...add);
  let out = JSON.stringify(d, null, 1);
  if (crlf) out = out.replace(/\n/g, '\r\n');
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + out + (raw.endsWith('\n') ? (crlf ? '\r\n' : '\n') : ''));
  console.log(`same: +${add.length}`);
}
