'use strict';
// Novedades de cierre de la 0.21.20: BIOS que se lee sola, nombre de la cuenta en la ISO y cuatro ajustes nuevos.
// Orden: inglés, portugués, francés, alemán.
// node.exe tools/i18n-add-0.21.20-cierre.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "BIOS: al abrir la sección se lee sola, como Drivers, sin pulsar antes ningún botón. En «Dejarla al máximo», los ajustes opcionales van aparte bajo su título, con el aviso de que no hacen falta y conviene probarlos de uno en uno.": [
    "BIOS: the section now reads itself as soon as you open it, like Drivers, with no button to press first. In “Max it out”, the optional settings sit apart under their own heading, with a note that you don’t need them and should try them one at a time.",
    "BIOS: ao abrir a seção ela é lida sozinha, como em Drivers, sem apertar nenhum botão antes. Em «Deixar no máximo», os ajustes opcionais ficam à parte, com título próprio e o aviso de que não são necessários e convém testá-los um de cada vez.",
    "BIOS : à l’ouverture de la section, la lecture démarre toute seule, comme dans Pilotes, sans bouton à presser avant. Dans « Tout au maximum », les réglages facultatifs sont à part, sous leur titre, avec la mention qu’ils ne sont pas nécessaires et qu’il vaut mieux les essayer un par un.",
    "BIOS: Beim Öffnen des Bereichs wird es von selbst gelesen, wie bei Treiber, ohne vorher eine Schaltfläche zu drücken. Unter „Aufs Maximum“ stehen die optionalen Einstellungen getrennt unter eigener Überschrift, mit dem Hinweis, dass du sie nicht brauchst und sie einzeln ausprobieren solltest."
  ],
  "ISO de Windows: el nombre de la cuenta local tiene su etiqueta a la vista y ya no viene escrito «Vigia». Escribe el tuyo o déjalo vacío: Windows te lo pide al instalar.": [
    "Windows ISO: the local account name now has a visible label and no longer comes filled in as “Vigia”. Type yours or leave it empty: Windows asks for it during setup.",
    "ISO do Windows: o nome da conta local tem sua etiqueta à vista e não vem mais preenchido com «Vigia». Escreva o seu ou deixe vazio: o Windows pede na instalação.",
    "ISO de Windows : le nom du compte local a son étiquette bien visible et n’est plus prérempli avec « Vigia ». Saisissez le vôtre ou laissez-le vide : Windows le demande à l’installation.",
    "Windows-ISO: Der Name des lokalen Kontos hat eine sichtbare Beschriftung und ist nicht mehr mit „Vigia“ vorausgefüllt. Trag deinen ein oder lass das Feld leer: Dann fragt Windows bei der Installation danach."
  ],
  "Ajustes: cuatro nuevos, sacados de la documentación de Microsoft: Paint sin funciones de IA, Bloc de notas sin funciones de IA, buscador sin destacados e Inicio sin la sección «Recomendado» (experimental). Avisan antes de aplicarse y se pueden deshacer. Todavía no están probados en un PC real.": [
    "Tweaks: four new ones, taken from Microsoft’s documentation: Paint without AI features, Notepad without AI features, Search without highlights and Start without the “Recommended” section (experimental). They ask before applying and can be undone. They haven’t been tested on a real PC yet.",
    "Ajustes: quatro novos, tirados da documentação da Microsoft: Paint sem funções de IA, Bloco de Notas sem funções de IA, Pesquisa sem destaques e Iniciar sem a seção «Recomendado» (experimental). Avisam antes de aplicar e dá para desfazer. Ainda não foram testados num PC real.",
    "Réglages : quatre nouveaux, tirés de la documentation de Microsoft : Paint sans fonctions d’IA, Bloc-notes sans fonctions d’IA, Recherche sans temps forts et Démarrer sans la section « Nos recommandations » (expérimental). Ils préviennent avant de s’appliquer et peuvent être annulés. Ils n’ont pas encore été testés sur un vrai PC.",
    "Tweaks: vier neue aus der Microsoft-Dokumentation: Paint ohne KI-Funktionen, Editor ohne KI-Funktionen, Suche ohne Highlights und Start ohne den Bereich „Empfohlen“ (experimentell). Sie fragen vor dem Anwenden nach und lassen sich rückgängig machen. Auf einem echten PC sind sie noch nicht getestet."
  ]
};
const TYPES = ['mejora', 'mejora', 'nuevo'];
const NOTAS = [
  '- **BIOS: se lee sola.** Al abrir la sección se lee sola, como Drivers, sin pulsar antes ningún botón. En «Dejarla al máximo», los ajustes opcionales van aparte bajo su título, con el aviso de que no hacen falta y conviene probarlos de uno en uno. Comprobado con datos simulados; falta verlo en un PC real.',
  '- **ISO de Windows: nombre de la cuenta.** El nombre de la cuenta local tiene su etiqueta a la vista y ya no viene escrito «Vigia». Escribe el tuyo o déjalo vacío: Windows te lo pide al instalar. No se ha creado una ISO nueva para probarlo; con el nombre vacío hace lo mismo que antes.',
  '- **Ajustes: cuatro nuevos.** Paint sin funciones de IA, Bloc de notas sin funciones de IA, buscador sin destacados e Inicio sin la sección «Recomendado» (experimental). Son directivas documentadas por Microsoft; avisan antes de aplicarse, no entran en los botones que aplican varios ajustes de golpe y se pueden deshacer. Ninguno se ha aplicado todavía en un PC real.'
];

// 1) changelog.json: los tres ítems al final de la línea de la 0.21.20, insertados como texto
const clFile = path.join(dir, '../changelog.json');
let cl = fs.readFileSync(clFile, 'utf8');
const keys = Object.keys(T);
const have = JSON.parse(cl.replace(/^\ufeff/, '')).find(v => v.version === '0.21.20').items.map(i => i.text);
const add = keys.map((k, i) => [k, TYPES[i]]).filter(([k]) => !have.includes(k));
if (add.length) {
  const lines = cl.split('\n');
  const li = lines.findIndex(l => l.startsWith('  {"version": "0.21.20"'));
  if (li < 0) throw Error('no encuentro la línea de la 0.21.20');
  const m = /\}\]\},(\r?)$/.exec(lines[li]);
  if (!m) throw Error('la línea de la 0.21.20 no acaba como se esperaba');
  const extra = add.map(([k, t]) => `, {"type": ${JSON.stringify(t)}, "text": ${JSON.stringify(k)}}`).join('');
  lines[li] = lines[li].slice(0, m.index + 1) + extra + ']},' + m[1];
  cl = lines.join('\n');
  JSON.parse(cl.replace(/^\ufeff/, ''));
  fs.writeFileSync(clFile, cl);
}
console.log('changelog +' + add.length);

// 2) notas: las tres viñetas antes de «Lo que no cambia» (CRLF)
const nFile = path.join(__dirname, '../docs/NOTAS_0.21.20.md');
let notas = fs.readFileSync(nFile, 'utf8');
const mark = '- **Lo que no cambia.**';
if (notas.split(mark).length !== 2) throw Error('notas: ancla');
const nuevas = NOTAS.filter(n => !notas.includes(n.slice(0, 40)));
notas = notas.replace(mark, nuevas.map(n => n + '\r\n').join('') + mark);
fs.writeFileSync(nFile, notas);
console.log('notas +' + nuevas.length);

// 3) traducciones
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(lang, n);
});
