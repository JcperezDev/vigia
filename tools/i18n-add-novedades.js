// Novedades 0.21.1: detector de tirones y panel Equipo. Uso: node tools/i18n-add-novedades.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
 "Juegos tiene «Detector de tirones»: eliges cuánto vigilar, abres tu juego y Vigia cuenta los tirones de la partida con los eventos de imagen de Windows, sin entrar en el juego ni tocar su antitrampas. Windows pide permiso una vez al empezar. Los juegos de Riot quedan fuera.": [
  "Games has a “Stutter detector”: choose how long to watch, open your game and Vigia counts the stutters in that session using Windows' frame events, without getting into the game or touching its anti-cheat. Windows asks for permission once at the start. Riot games are left out.",
  "Jogos tem o «Detector de travadas»: você escolhe quanto tempo vigiar, abre seu jogo e o Vigia conta as travadas da partida com os eventos de imagem do Windows, sem entrar no jogo nem mexer no antitrapaça. O Windows pede permissão uma vez no início. Os jogos da Riot ficam de fora.",
  "Jeux propose le « Détecteur de saccades » : tu choisis combien de temps surveiller, tu lances ton jeu et Vigia compte les saccades de la partie avec les événements d'image de Windows, sans entrer dans le jeu ni toucher à son anti-triche. Windows demande l'autorisation une fois au début. Les jeux Riot sont exclus.",
  "Spiele hat jetzt den „Ruckler-Detektor“: Du wählst, wie lange beobachtet wird, startest dein Spiel und Vigia zählt die Ruckler der Runde über die Bild-Ereignisse von Windows, ohne ins Spiel einzugreifen oder den Anti-Cheat anzufassen. Windows fragt einmal zu Beginn um Erlaubnis. Riot-Spiele sind ausgenommen."
 ],
 "Nuevo apartado «Equipo»: procesador con sus cachés e instrucciones, placa y BIOS, memoria por ranura y canal, timings de los perfiles EXPO/XMP leídos de la propia RAM, gráfica con su memoria de vídeo y una prueba de velocidad del procesador para comparar tu PC consigo mismo. Lo que Windows no deja leer sale N/D.": [
  "New “System” section: processor with its caches and instructions, board and BIOS, memory by slot and channel, EXPO/XMP profile timings read from the RAM itself, graphics card with its video memory, and a processor speed test to compare your PC with itself. Whatever Windows doesn't let us read shows N/D.",
  "Nova seção «Computador»: processador com caches e instruções, placa e BIOS, memória por slot e canal, timings dos perfis EXPO/XMP lidos da própria RAM, placa de vídeo com sua memória e um teste de velocidade do processador para comparar seu PC com ele mesmo. O que o Windows não deixa ler aparece N/D.",
  "Nouvelle section « Ordinateur » : processeur avec ses caches et instructions, carte mère et BIOS, mémoire par emplacement et canal, timings des profils EXPO/XMP lus dans la RAM elle-même, carte graphique avec sa mémoire vidéo et un test de vitesse du processeur pour comparer ton PC avec lui-même. Ce que Windows ne laisse pas lire s'affiche N/D.",
  "Neuer Bereich „System“: Prozessor mit Caches und Befehlssätzen, Board und BIOS, Speicher nach Steckplatz und Kanal, Timings der EXPO/XMP-Profile direkt aus dem RAM, Grafikkarte mit Grafikspeicher und ein Prozessor-Geschwindigkeitstest, um deinen PC mit sich selbst zu vergleichen. Was Windows nicht lesen lässt, steht als N/D da."
 ]
};
const SAME = [];
for (const [i, lang] of ['en', 'pt', 'fr', 'de'].entries()) {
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
// textos que a propósito salen igual (nombres, marcas, líneas de diagnóstico)
const sf = path.join(dir, 'same.json');
const same = JSON.parse(fs.readFileSync(sf, 'utf8'));
let s = 0; for (const k of SAME) if (!same.includes(k)) { same.push(k); s++; }
fs.writeFileSync(sf, JSON.stringify(same, null, 1));
console.log(`same: +${s}`);
