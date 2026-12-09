// Novedades de 0.21.6 en en/pt/fr/de. Uso: node tools/i18n-add-0216.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  "Apps, juegos, Red y Velocidad": [
    "Apps, games, Network and Speed",
    "Apps, jogos, Rede e Velocidade",
    "Applis, jeux, Réseau et Vitesse",
    "Apps, Spiele, Netzwerk und Geschwindigkeit"
  ],
  "Apps de Windows: dos pestañas, Programas y Apps. Cada programa tiene su botón Desinstalar, que abre su propio desinstalador con tus permisos; lo que no se puede quitar va al final.": [
    "Windows apps: two tabs, Programs and Apps. Each program has its own Uninstall button, which opens its own uninstaller with your permissions; what can't be removed goes last.",
    "Apps do Windows: duas abas, Programas e Apps. Cada programa tem seu botão Desinstalar, que abre o próprio desinstalador com suas permissões; o que não pode ser removido fica no fim.",
    "Apps Windows : deux onglets, Programmes et Apps. Chaque programme a son bouton Désinstaller, qui ouvre son propre désinstalleur avec vos autorisations ; ce qui ne peut pas être retiré passe à la fin.",
    "Windows-Apps: zwei Tabs, Programme und Apps. Jedes Programm hat seine Schaltfläche Deinstallieren, die das eigene Deinstallationsprogramm mit deinen Rechten öffnet; was nicht entfernt werden kann, steht am Ende."
  ],
  "Tus juegos: los busca en todos los discos, también en bibliotecas y carpetas de tiendas que Windows no tiene registradas.": [
    "Your games: it looks for them on every drive, including store libraries and folders Windows doesn't have registered.",
    "Seus jogos: procura em todos os discos, também em bibliotecas e pastas de lojas que o Windows não tem registradas.",
    "Vos jeux : ils sont cherchés sur tous les disques, y compris dans les bibliothèques et dossiers de boutiques que Windows n'a pas enregistrés.",
    "Deine Spiele: Es sucht auf allen Laufwerken, auch in Bibliotheken und Store-Ordnern, die Windows nicht registriert hat."
  ],
  "Red: pantalla nueva y prueba de DNS por juego (Valorant, LoL, Fortnite, CS2, CoD y EA). Medir no cambia nada; cambiar el DNS sigue siendo con tu botón.": [
    "Network: new screen and DNS test per game (Valorant, LoL, Fortnite, CS2, CoD and EA). Measuring changes nothing; changing the DNS is still done with your button.",
    "Rede: tela nova e teste de DNS por jogo (Valorant, LoL, Fortnite, CS2, CoD e EA). Medir não muda nada; trocar o DNS continua sendo com o seu botão.",
    "Réseau : nouvel écran et test DNS par jeu (Valorant, LoL, Fortnite, CS2, CoD et EA). Mesurer ne change rien ; changer le DNS se fait toujours avec votre bouton.",
    "Netzwerk: neuer Bildschirm und DNS-Test pro Spiel (Valorant, LoL, Fortnite, CS2, CoD und EA). Messen ändert nichts; den DNS ändert weiterhin nur deine Schaltfläche."
  ],
  "Equipo → Velocidad: dos cifras claras, un hilo y todo el procesador, comparadas con la vez anterior.": [
    "System → Speed: two clear numbers, one thread and the whole processor, compared with the previous time.",
    "Computador → Velocidade: dois números claros, uma thread e o processador inteiro, comparados com a vez anterior.",
    "Ordinateur → Vitesse : deux chiffres clairs, un thread et le processeur entier, comparés à la fois précédente.",
    "System → Geschwindigkeit: zwei klare Zahlen, ein Thread und der ganze Prozessor, verglichen mit dem letzten Mal."
  ],
  "Modo simple: botón «Comparar la velocidad» para medir otra vez después de aplicarlo.": [
    "Simple mode: “Compare speed” button to measure again after applying it.",
    "Modo simples: botão «Comparar a velocidade» para medir de novo depois de aplicá-lo.",
    "Mode simple : bouton « Comparer la vitesse » pour mesurer à nouveau après l'avoir appliqué.",
    "Einfacher Modus: Schaltfläche „Geschwindigkeit vergleichen“, um nach dem Anwenden erneut zu messen."
  ],
  "Sugerencias: Re-Size BAR con gráficas de cualquier marca y aviso si el DNS que mediste va lento para tu juego.": [
    "Suggestions: Re-Size BAR with graphics cards of any brand, and a notice if the DNS you measured is slow for your game.",
    "Sugestões: Re-Size BAR com placas de vídeo de qualquer marca e aviso se o DNS que você mediu está lento para o seu jogo.",
    "Suggestions : Re-Size BAR avec les cartes graphiques de toutes marques, et un avertissement si le DNS que vous avez mesuré est lent pour votre jeu.",
    "Vorschläge: Re-Size BAR mit Grafikkarten jeder Marke und ein Hinweis, wenn der gemessene DNS für dein Spiel langsam ist."
  ],
  "Los números salen con el formato de tu idioma.": [
    "Numbers use your language's format.",
    "Os números saem no formato do seu idioma.",
    "Les nombres s'affichent au format de votre langue.",
    "Zahlen erscheinen im Format deiner Sprache."
  ],
  "Monitor: «Lo que más consume» ya no se queda en «Midiendo…».": [
    "Monitor: “What's using the most” no longer gets stuck on “Measuring…”.",
    "Monitor: «O que mais consome» já não fica parado em «Medindo…».",
    "Moniteur : « Ce qui consomme le plus » ne reste plus bloqué sur « Mesure… ».",
    "Monitor: „Was am meisten verbraucht“ bleibt nicht mehr bei „Wird gemessen…“ hängen."
  ]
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
    if (d[es] !== tr[i]) { d[es] = tr[i]; added++; }
  }
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + JSON.stringify(d));
  console.log(`${lang}: +${added}`);
}
