// Red (DNS por juego) y Equipo › Velocidad rehechos (en/pt/fr/de). Uso: node tools/i18n-add-red-juego.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
 "¿Qué DNS te conviene?": [
  "Which DNS suits you?",
  "Qual DNS te convém?",
  "Quel DNS te convient ?",
  "Welcher DNS passt zu dir?"
 ],
 "{0} de {1} sin respuesta": [
  "{0} of {1} with no reply",
  "{0} de {1} sem resposta",
  "{0} sur {1} sans réponse",
  "{0} von {1} ohne Antwort"
 ],
 "Algunos DNS te mandan a otro servidor de entrada del juego; por eso «Conectar» cambia entre ellos.": [
  "Some DNS send you to a different entry server for the game; that is why “Connect” varies between them.",
  "Alguns DNS te mandam para outro servidor de entrada do jogo; por isso «Conectar» muda entre eles.",
  "Certains DNS t’envoient vers un autre serveur d’entrée du jeu ; c’est pour ça que « Connecter » change d’un DNS à l’autre.",
  "Manche DNS schicken dich zu einem anderen Einstiegsserver des Spiels; deshalb unterscheidet sich „Verbinden“ zwischen ihnen."
 ],
 "Asia": [
  "Asia",
  "Ásia",
  "Asie",
  "Asien"
 ],
 "bloquea el juego": [
  "blocks the game",
  "bloqueia o jogo",
  "bloque le jeu",
  "blockiert das Spiel"
 ],
 "Brasil": [
  "Brazil",
  "Brasil",
  "Brésil",
  "Brasilien"
 ],
 "buscar {0} · conectar {1}": [
  "look up {0} · connect {1}",
  "buscar {0} · conectar {1}",
  "chercher {0} · connecter {1}",
  "suchen {0} · verbinden {1}"
 ],
 "Buscar el servidor: {0} · Conectar con él: {1}": [
  "Look up the server: {0} · Connect to it: {1}",
  "Buscar o servidor: {0} · Conectar a ele: {1}",
  "Chercher le serveur : {0} · S’y connecter : {1}",
  "Server suchen: {0} · Mit ihm verbinden: {1}"
 ],
 "El ping dentro de la partida va al servidor que el juego te asigna por región y no cambia con el DNS.": [
  "In-match ping goes to the server the game assigns you by region and does not change with DNS.",
  "O ping dentro da partida vai para o servidor que o jogo te atribui por região e não muda com o DNS.",
  "Le ping en partie va au serveur que le jeu t’attribue selon la région et ne change pas avec le DNS.",
  "Der Ping im Match geht an den Server, den dir das Spiel nach Region zuteilt, und ändert sich nicht mit dem DNS."
 ],
 "Europa": [
  "Europe",
  "Europa",
  "Europe",
  "Europa"
 ],
 "Lo que tarda cada DNS en contestar. Un DNS rápido abre webs y conecta antes; el ping de la partida no cambia.": [
  "How long each DNS takes to answer. A fast DNS opens sites and connects sooner; in-match ping does not change.",
  "Quanto cada DNS demora para responder. Um DNS rápido abre sites e conecta antes; o ping da partida não muda.",
  "Le temps que met chaque DNS à répondre. Un DNS rapide ouvre les sites et se connecte plus vite ; le ping en partie ne change pas.",
  "Wie lange jeder DNS zum Antworten braucht. Ein schneller DNS öffnet Seiten und verbindet früher; der Ping im Match ändert sich nicht."
 ],
 "Medir no cambia nada. Cambiar el DNS pide confirmar y guarda el de antes.": [
  "Measuring changes nothing. Changing DNS asks you to confirm and keeps the previous one.",
  "Medir não muda nada. Mudar o DNS pede confirmação e guarda o anterior.",
  "Mesurer ne change rien. Changer de DNS demande confirmation et garde l’ancien.",
  "Messen ändert nichts. Den DNS zu ändern fragt nach und merkt sich den vorherigen."
 ],
 "Mide, con cada DNS, lo que tarda en buscar los servidores de entrada de {0} (cuenta, tienda, buscar partida) y en conectar con ellos. No cambia tu DNS.": [
  "Measures, with each DNS, how long it takes to look up {0}’s entry servers (account, store, matchmaking) and connect to them. Your DNS is not changed.",
  "Mede, com cada DNS, quanto demora para buscar os servidores de entrada de {0} (conta, loja, procurar partida) e conectar a eles. Não muda o teu DNS.",
  "Mesure, avec chaque DNS, le temps pour trouver les serveurs d’entrée de {0} (compte, boutique, recherche de partie) et s’y connecter. Ton DNS ne change pas.",
  "Misst mit jedem DNS, wie lange es dauert, die Einstiegsserver von {0} (Konto, Shop, Spielersuche) zu finden und sich mit ihnen zu verbinden. Dein DNS bleibt unverändert."
 ],
 "Navegar": [
  "Browsing",
  "Navegar",
  "Navigation",
  "Surfen"
 ],
 "Ningún otro DNS respondió mejor desde aquí.": [
  "No other DNS answered better from here.",
  "Nenhum outro DNS respondeu melhor daqui.",
  "Aucun autre DNS n’a mieux répondu d’ici.",
  "Kein anderer DNS hat von hier aus besser geantwortet."
 ],
 "Norteamérica centro": [
  "North America central",
  "América do Norte central",
  "Amérique du Nord centre",
  "Nordamerika Mitte"
 ],
 "Norteamérica este": [
  "North America east",
  "América do Norte leste",
  "Amérique du Nord est",
  "Nordamerika Ost"
 ],
 "Norteamérica oeste": [
  "North America west",
  "América do Norte oeste",
  "Amérique du Nord ouest",
  "Nordamerika West"
 ],
 "Oceanía": [
  "Oceania",
  "Oceania",
  "Océanie",
  "Ozeanien"
 ],
 "Oriente Medio": [
  "Middle East",
  "Oriente Médio",
  "Moyen-Orient",
  "Naher Osten"
 ],
 "Para {0}, {1} es el que antes encuentra y conecta desde tu conexión.": [
  "For {0}, {1} finds and connects fastest from your connection.",
  "Para {0}, {1} é o que encontra e conecta mais rápido na tua conexão.",
  "Pour {0}, {1} est celui qui trouve et se connecte le plus vite depuis ta connexion.",
  "Für {0} findet und verbindet {1} von deiner Verbindung aus am schnellsten."
 ],
 "Para {0}, tu DNS ya va casi igual que el mejor. No hace falta cambiarlo.": [
  "For {0}, your DNS is already about as fast as the best. No need to change it.",
  "Para {0}, o teu DNS já está quase igual ao melhor. Não precisa mudar.",
  "Pour {0}, ton DNS est déjà presque aussi rapide que le meilleur. Inutile de le changer.",
  "Für {0} ist dein DNS schon fast so schnell wie der beste. Du musst ihn nicht ändern."
 ],
 "Ping real a los servidores de cada región que publica el juego. No cambia con el DNS: en el juego, elige la región con menos ping.": [
  "Real ping to the servers of each region the game publishes. It does not change with DNS: in the game, pick the region with the lowest ping.",
  "Ping real aos servidores de cada região que o jogo publica. Não muda com o DNS: no jogo, escolhe a região com menos ping.",
  "Ping réel vers les serveurs de chaque région que publie le jeu. Il ne change pas avec le DNS : dans le jeu, choisis la région avec le ping le plus bas.",
  "Echter Ping zu den Servern jeder Region, die das Spiel veröffentlicht. Er ändert sich nicht mit dem DNS: Wähle im Spiel die Region mit dem niedrigsten Ping."
 ],
 "Preguntando a cada DNS por los servidores de {0}… (unos 15 s)": [
  "Asking each DNS for {0}’s servers… (about 15 s)",
  "Perguntando a cada DNS pelos servidores de {0}… (uns 15 s)",
  "Interrogation de chaque DNS sur les serveurs de {0}… (environ 15 s)",
  "Frage jeden DNS nach den Servern von {0}… (etwa 15 s)"
 ],
 "Probando…": [
  "Testing…",
  "Testando…",
  "Test en cours…",
  "Teste…"
 ],
 "Probar para": [
  "Test for",
  "Testar para",
  "Tester pour",
  "Testen für"
 ],
 "Prueba los DNS públicos desde tu conexión. Un DNS rápido abre webs y conecta antes; el ping de la partida no cambia.": [
  "Tests public DNS from your connection. A fast DNS opens sites and connects sooner; in-match ping does not change.",
  "Testa os DNS públicos na tua conexão. Um DNS rápido abre sites e conecta antes; o ping da partida não muda.",
  "Teste les DNS publics depuis ta connexion. Un DNS rapide ouvre les sites et se connecte plus vite ; le ping en partie ne change pas.",
  "Testet öffentliche DNS von deiner Verbindung aus. Ein schneller DNS öffnet Seiten und verbindet früher; der Ping im Match ändert sich nicht."
 ],
 "Todos los DNS te mandan a los mismos servidores de {0}: el DNS solo cambia lo que tarda en encontrarlos, no la conexión con ellos.": [
  "Every DNS sends you to the same {0} servers: DNS only changes how long it takes to find them, not the connection to them.",
  "Todos os DNS te mandam para os mesmos servidores de {0}: o DNS só muda quanto demora para encontrá-los, não a conexão com eles.",
  "Tous les DNS t’envoient vers les mêmes serveurs de {0} : le DNS ne change que le temps pour les trouver, pas la connexion avec eux.",
  "Jeder DNS schickt dich zu denselben {0}-Servern: Der DNS ändert nur, wie lange das Finden dauert, nicht die Verbindung zu ihnen."
 ],
 "Total = buscar (lo que tarda el DNS en contestar) + conectar (lo que tarda en abrir conexión con el servidor que ese DNS te da). Menos es mejor.": [
  "Total = look up (how long the DNS takes to answer) + connect (how long it takes to open a connection to the server that DNS gives you). Lower is better.",
  "Total = buscar (quanto o DNS demora para responder) + conectar (quanto demora para abrir conexão com o servidor que esse DNS te dá). Menos é melhor.",
  "Total = chercher (temps de réponse du DNS) + connecter (temps pour ouvrir une connexion avec le serveur que ce DNS te donne). Moins, c’est mieux.",
  "Gesamt = suchen (wie lange der DNS zum Antworten braucht) + verbinden (wie lange der Verbindungsaufbau zum Server dauert, den dir dieser DNS gibt). Weniger ist besser."
 ],
 "Tu DNS bloquea {0}: no te deja entrar.": [
  "Your DNS blocks {0}: it won’t let you in.",
  "O teu DNS bloqueia {0}: não te deixa entrar.",
  "Ton DNS bloque {0} : il ne te laisse pas entrer.",
  "Dein DNS blockiert {0}: Er lässt dich nicht rein."
 ],
 "Tu ping a cada región de {0}": [
  "Your ping to each {0} region",
  "O teu ping para cada região de {0}",
  "Ton ping vers chaque région de {0}",
  "Dein Ping zu jeder Region von {0}"
 ],
 "{0} % más que la vez anterior": [
  "{0}% more than last time",
  "{0} % a mais que da última vez",
  "{0} % de plus que la dernière fois",
  "{0} % mehr als beim letzten Mal"
 ],
 "{0} % menos que la vez anterior": [
  "{0}% less than last time",
  "{0} % a menos que da última vez",
  "{0} % de moins que la dernière fois",
  "{0} % weniger als beim letzten Mal"
 ],
 "Igual que la vez anterior (menos de un 5 % de diferencia)": [
  "Same as last time (less than 5% apart)",
  "Igual à última vez (menos de 5 % de diferença)",
  "Pareil que la dernière fois (moins de 5 % d’écart)",
  "Wie beim letzten Mal (weniger als 5 % Unterschied)"
 ],
 "los {0} hilos a la vez": [
  "all {0} threads at once",
  "os {0} threads ao mesmo tempo",
  "les {0} threads en même temps",
  "alle {0} Threads gleichzeitig"
 ],
 "Mediciones anteriores ({0})": [
  "Earlier runs ({0})",
  "Medições anteriores ({0})",
  "Mesures précédentes ({0})",
  "Frühere Messungen ({0})"
 ],
 "Medido el {0}. Más puntos es mejor. Sirven para comparar este PC consigo mismo, no con otros programas.": [
  "Measured on {0}. More points is better. Use them to compare this PC with itself, not with other programs.",
  "Medido em {0}. Mais pontos é melhor. Servem para comparar este PC com ele mesmo, não com outros programas.",
  "Mesuré le {0}. Plus de points, c’est mieux. Ça sert à comparer ce PC avec lui-même, pas avec d’autres programmes.",
  "Gemessen am {0}. Mehr Punkte sind besser. Sie dienen dazu, diesen PC mit sich selbst zu vergleichen, nicht mit anderen Programmen."
 ],
 "Mide cuánto trabaja tu procesador. Mídelo antes y después de cambiar algo para ver si ganaste o perdiste.": [
  "Measures how much work your processor does. Run it before and after a change to see if you gained or lost.",
  "Mede quanto o teu processador trabalha. Mede antes e depois de mudar algo para ver se ganhaste ou perdeste.",
  "Mesure combien travaille ton processeur. Mesure avant et après un changement pour voir si tu as gagné ou perdu.",
  "Misst, wie viel dein Prozessor schafft. Miss vor und nach einer Änderung, um zu sehen, ob du gewonnen oder verloren hast."
 ],
 "Midiendo… (6 s)": [
  "Measuring… (6 s)",
  "Medindo… (6 s)",
  "Mesure… (6 s)",
  "Messe… (6 s)"
 ],
 "Todavía no has medido. Cierra los juegos antes: con uno abierto no se mide.": [
  "You haven’t measured yet. Close your games first: it won’t measure with one open.",
  "Ainda não mediste. Fecha os jogos antes: com um aberto não mede.",
  "Tu n’as pas encore mesuré. Ferme tes jeux avant : avec un jeu ouvert, ça ne mesure pas.",
  "Noch nicht gemessen. Schließ vorher deine Spiele: Mit einem offenen Spiel wird nicht gemessen."
 ],
 "Todo el procesador": [
  "Whole processor",
  "Processador inteiro",
  "Tout le processeur",
  "Ganzer Prozessor"
 ],
 "una sola tarea a la vez": [
  "one task at a time",
  "uma tarefa de cada vez",
  "une seule tâche à la fois",
  "eine Aufgabe nach der anderen"
 ],
 "Velocidad del procesador": [
  "Processor speed",
  "Velocidade do processador",
  "Vitesse du processeur",
  "Prozessorgeschwindigkeit"
 ]
};
const SAME = ["Apex / EA FC", "dns-rank net-regions", "gm-tbl hw-wide hb", "hb-delta {0}"];
const STALE = ['nh-ip nh-good'];
const read = (f) => { const raw = fs.readFileSync(f, 'utf8'); const bom = raw.charCodeAt(0) === 0xfeff; return [JSON.parse(bom ? raw.slice(1) : raw), bom]; };
for (const [i, lang] of ['en', 'pt', 'fr', 'de'].entries()) {
  const f = path.join(dir, `${lang}.json`); const [d, bom] = read(f); let added = 0;
  for (const [es, tr] of Object.entries(T)) { if (tr.length !== 4) throw new Error(`faltan idiomas: ${es}`); if (!(es in d)) { d[es] = tr[i]; added++; } }
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + JSON.stringify(d)); console.log(`${lang}: +${added}`);
}
{ const f = path.join(dir, 'same.json'); const [s, bom] = read(f); const out = s.filter((k) => !STALE.includes(k)); for (const k of SAME) if (!out.includes(k)) out.push(k);
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + JSON.stringify(out, null, 1)); console.log(`same: ${out.length}`); }
