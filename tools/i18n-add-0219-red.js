// Red más clara: ping por región primero, DNS por juego sin columna repetida (0.21.9) en en/pt/fr/de. Uso: node tools/i18n-add-0219-red.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  "Para {0}, tu DNS ya es el más rápido desde tu conexión. No hace falta cambiarlo.": ["For {0}, your DNS is already the fastest from your connection. No need to change it.", "Para {0}, o teu DNS já é o mais rápido na tua conexão. Não precisa mudar.", "Pour {0}, ton DNS est déjà le plus rapide depuis ta connexion. Inutile de le changer.", "Für {0} ist dein DNS von deiner Verbindung aus schon der schnellste. Du musst ihn nicht ändern."],
  "Tu ping en la partida, por región de {0}": ["Your in-match ping, by {0} region", "Teu ping na partida, por região de {0}", "Ton ping en partie, par région de {0}", "Dein Ping im Match, nach {0}-Region"],
  "Esto sí lo notas jugando. No cambia con el DNS: en el juego, elige la región con menos ping.": ["This is what you feel while playing. It doesn't change with DNS: in the game, pick the region with the lowest ping.", "Isto sim você sente jogando. Não muda com o DNS: no jogo, escolha a região com menos ping.", "C’est ce que tu ressens en jouant. Ça ne change pas avec le DNS : dans le jeu, choisis la région avec le ping le plus bas.", "Das merkst du beim Spielen. Es ändert sich nicht mit dem DNS: Wähle im Spiel die Region mit dem niedrigsten Ping."],
  "Entrar al juego: qué DNS encuentra antes sus servidores": ["Getting into the game: which DNS finds its servers first", "Entrar no jogo: qual DNS encontra antes os servidores", "Entrer dans le jeu : quel DNS trouve ses serveurs en premier", "Ins Spiel kommen: Welcher DNS findet seine Server zuerst"],
  "Conectar con ellos tarda lo mismo con cualquier DNS ({0}): todos llevan a los mismos servidores.": ["Connecting to them takes the same with any DNS ({0}): they all lead to the same servers.", "Conectar a eles demora o mesmo com qualquer DNS ({0}): todos levam aos mesmos servidores.", "S’y connecter prend le même temps avec n’importe quel DNS ({0}) : tous mènent aux mêmes serveurs.", "Die Verbindung zu ihnen dauert mit jedem DNS gleich lang ({0}): Alle führen zu denselben Servern."],
  "Solo cuenta al abrir el juego y al buscar partida. El ping dentro de la partida no cambia con el DNS.": ["It only counts when opening the game and searching for a match. Your ping inside the match doesn't change with DNS.", "Só conta ao abrir o jogo e ao procurar partida. O ping dentro da partida não muda com o DNS.", "Ça ne compte qu’à l’ouverture du jeu et à la recherche de partie. Le ping en partie ne change pas avec le DNS.", "Das zählt nur beim Starten des Spiels und bei der Spielersuche. Der Ping im Match ändert sich nicht mit dem DNS."],
  "Lo que tarda este DNS en encontrar los servidores del juego.": ["How long this DNS takes to find the game's servers.", "Quanto este DNS demora para encontrar os servidores do jogo.", "Le temps que met ce DNS à trouver les serveurs du jeu.", "Wie lange dieser DNS braucht, um die Server des Spiels zu finden."],
  "Nada que arreglar: ningún ajuste de red te frena.": ["Nothing to fix: no network setting is holding you back.", "Nada para arrumar: nenhum ajuste de rede te atrasa.", "Rien à corriger : aucun réglage réseau ne te ralentit.", "Nichts zu beheben: Keine Netzwerkeinstellung bremst dich."],
};
// texto técnico que no se traduce
const SAME = ['dns-rank dns-game{0}', 'net-row net-allok lv-ok'];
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
