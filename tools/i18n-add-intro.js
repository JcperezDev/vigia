// Textos de la animación de entrada y su opción en Configuración (en, pt, fr, de). Uso: node tools/i18n-add-intro.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  '{0} núcleos · {1} hilos': ['{0} cores · {1} threads', '{0} núcleos · {1} threads', '{0} cœurs · {1} threads', '{0} Kerne · {1} Threads'],
  '{0} GB de VRAM': ['{0} GB VRAM', '{0} GB de VRAM', '{0} Go de VRAM', '{0} GB VRAM'],
  'Al abrir Vigia': ['When Vigia opens', 'Ao abrir o Vigia', "À l'ouverture de Vigia", 'Beim Öffnen von Vigia'],
  'Animación de entrada': ['Opening animation', 'Animação de abertura', "Animation d'ouverture", 'Startanimation'],
  'Un clic o una tecla la salta.': ['A click or any key skips it.', 'Um clique ou uma tecla pula a animação.', 'Un clic ou une touche la passe.', 'Ein Klick oder eine Taste überspringt sie.'],
  'Animación al abrir Vigia: el cubo del logo se arma, muestra tu procesador, tu gráfica y tu memoria, y vuela a su sitio mientras se abre la app. Un clic o una tecla la salta, y se puede apagar en Configuración.': [
    'Animation when Vigia opens: the logo cube assembles itself, shows your processor, graphics card and memory, and flies to its spot while the app opens. A click or any key skips it, and you can turn it off in Settings.',
    'Animação ao abrir o Vigia: o cubo do logo se monta, mostra seu processador, sua placa de vídeo e sua memória, e voa para o seu lugar enquanto o app abre. Um clique ou uma tecla pula a animação, e dá para desligá-la em Configurações.',
    "Animation à l'ouverture de Vigia : le cube du logo s'assemble, affiche votre processeur, votre carte graphique et votre mémoire, puis file à sa place pendant que l'application s'ouvre. Un clic ou une touche la passe, et vous pouvez la désactiver dans Paramètres.",
    'Animation beim Öffnen von Vigia: Der Würfel des Logos setzt sich zusammen, zeigt deinen Prozessor, deine Grafikkarte und deinen Arbeitsspeicher und fliegt an seinen Platz, während sich die App öffnet. Ein Klick oder eine Taste überspringt sie, und in den Einstellungen lässt sie sich ausschalten.'],
  'Verla ahora': ['Watch it now', 'Ver agora', 'La voir maintenant', 'Jetzt ansehen'],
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
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + JSON.stringify(d));
  console.log(`${lang}: +${added}`);
}
