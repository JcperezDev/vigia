// Tus juegos: logos, más tiendas y menos texto (en/pt/fr/de). Uso: node tools/i18n-add-juegos.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
 "{0} · su antitrampas no deja tocarlo": ["{0} · its anti-cheat doesn't allow changes", "{0} · o antitrapaça não deixa mexer", "{0} · son anti-triche ne permet pas d'y toucher", "{0} · sein Anti-Cheat erlaubt keine Änderungen"],
 "Duración": ["Duration", "Duração", "Durée", "Dauer"],
 "¿Cómo funciona?": [
  "How does it work?",
  "Como funciona?",
  "Comment ça marche ?",
  "Wie funktioniert das?"
 ],
 "¿Falta alguno? Elige su .exe.": [
  "Missing one? Pick its .exe.",
  "Falta algum? Escolha o .exe dele.",
  "Il en manque un ? Choisissez son .exe.",
  "Fehlt eins? Wähl seine .exe."
 ],
 "Ajustes de Windows para cada juego. Todo se puede deshacer.": [
  "Windows settings for each game. Everything can be undone.",
  "Ajustes do Windows para cada jogo. Tudo pode ser desfeito.",
  "Réglages Windows pour chaque jeu. Tout peut être annulé.",
  "Windows-Einstellungen für jedes Spiel. Alles lässt sich rückgängig machen."
 ],
 "Juego de Riot: Vigia no lo toca (antitrampas Vanguard).": [
  "Riot game: Vigia doesn't touch it (Vanguard anti-cheat).",
  "Jogo da Riot: o Vigia não mexe nele (antitrapaça Vanguard).",
  "Jeu Riot : Vigia n'y touche pas (anti-triche Vanguard).",
  "Riot-Spiel: Vigia rührt es nicht an (Anti-Cheat Vanguard)."
 ],
 "Mide los tirones de tu próxima partida sin tocar el juego. Los de Riot no se miden.": [
  "Measures the stutters in your next match without touching the game. Riot games aren't measured.",
  "Mede as travadas da sua próxima partida sem mexer no jogo. Os da Riot não são medidos.",
  "Mesure les saccades de votre prochaine partie sans toucher au jeu. Les jeux Riot ne sont pas mesurés.",
  "Misst die Ruckler deiner nächsten Runde, ohne das Spiel anzurühren. Riot-Spiele werden nicht gemessen."
 ],
 "No encontré juegos instalados. Puedes agregar uno con «Agregar juego».": [
  "I didn't find any installed games. You can add one with \"Add game\".",
  "Não encontrei jogos instalados. Você pode adicionar um com «Adicionar jogo».",
  "Je n'ai trouvé aucun jeu installé. Vous pouvez en ajouter un avec « Ajouter un jeu ».",
  "Ich habe keine installierten Spiele gefunden. Du kannst eins mit „Spiel hinzufügen“ hinzufügen."
 ],
 "Sin ajustes": [
  "No settings",
  "Sem ajustes",
  "Aucun réglage",
  "Keine Einstellungen"
 ],
 "Vigia no toca los juegos de Riot: su antitrampas (Vanguard) podría tomarlo como trampa.": [
  "Vigia doesn't touch Riot games: their anti-cheat (Vanguard) could treat it as cheating.",
  "O Vigia não mexe nos jogos da Riot: o antitrapaça deles (Vanguard) poderia ver isso como trapaça.",
  "Vigia ne touche pas aux jeux Riot : leur anti-triche (Vanguard) pourrait y voir de la triche.",
  "Vigia rührt Riot-Spiele nicht an: Ihr Anti-Cheat (Vanguard) könnte das als Cheaten werten."
 ],
 "«Tus juegos» enseña el logo de cada juego, sacado de su propio .exe, y encuentra también Minecraft, los juegos de Rockstar, osu! y los de Riot (estos últimos solo para verlos: Vigia no les toca nada). Menos texto, y el detector de tirones elige la duración con tres botones.": [
  "\"Your games\" shows each game's logo, taken from its own .exe, and also finds Minecraft, Rockstar games, osu! and Riot games (the latter only so you can see them: Vigia doesn't touch them). Less text, and the stutter detector picks the duration with three buttons.",
  "«Seus jogos» mostra o logo de cada jogo, tirado do próprio .exe, e também encontra Minecraft, os jogos da Rockstar, osu! e os da Riot (estes só para ver: o Vigia não mexe em nada neles). Menos texto, e o detector de travadas escolhe a duração com três botões.",
  "« Vos jeux » affiche le logo de chaque jeu, tiré de son propre .exe, et trouve aussi Minecraft, les jeux Rockstar, osu! et les jeux Riot (ces derniers seulement pour les voir : Vigia n'y touche pas). Moins de texte, et le détecteur de saccades choisit la durée avec trois boutons.",
  "„Deine Spiele“ zeigt das Logo jedes Spiels, aus seiner eigenen .exe, und findet auch Minecraft, Rockstar-Spiele, osu! und Riot-Spiele (Letztere nur zum Ansehen: Vigia rührt sie nicht an). Weniger Text, und der Ruckler-Detektor wählt die Dauer mit drei Knöpfen."
 ]
};
const SAME = ["^(LeagueClient|LoR|League of Legends)", "gl-ico gl-ini", "Minecraft Launcher", "Minecraft: Java Edition", "Riot", "Riot Games", "Rockstar"];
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
