// Textos nuevos tras el candidato 0.21.5 (ratón y Apps de Windows) en en/pt/fr/de. Uso: node tools/i18n-add-0215b.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  "En este modo no queda nada que quitar": ["Nothing left to remove in this mode", "Neste modo não sobra nada para remover", "Plus rien à retirer dans ce mode", "In diesem Modus gibt es nichts mehr zu entfernen"],
  "En modo Seguro no queda nada que quitar": ["Nothing left to remove in Safe mode", "No modo Seguro não sobra nada para remover", "Plus rien à retirer en mode Sûr", "Im sicheren Modus gibt es nichts mehr zu entfernen"],
  "Lo que queda lo necesita Windows o se elige en otro modo.": ["What's left is needed by Windows or is chosen in another mode.", "O que sobra o Windows precisa ou se escolhe em outro modo.", "Ce qui reste, Windows en a besoin ou se choisit dans un autre mode.", "Was übrig ist, braucht Windows oder wird in einem anderen Modus gewählt."],
  "Tu Windows ya no trae apps de sobra: lo que queda lo necesita Windows o es útil.": ["Your Windows has no extra apps left: what remains is needed by Windows or is useful.", "Seu Windows já não tem apps sobrando: o que resta o Windows precisa ou é útil.", "Votre Windows n'a plus d'apps en trop : ce qui reste, Windows en a besoin ou est utile.", "Dein Windows hat keine überflüssigen Apps mehr: Was bleibt, braucht Windows oder ist nützlich."],
  "Ver en Personalizado": ["See in Custom", "Ver em Personalizado", "Voir en Personnalisé", "In „Benutzerdefiniert“ ansehen"],
  "Ver en Avanzado": ["See in Advanced", "Ver em Avançado", "Voir en Avancé", "In „Erweitert“ ansehen"],
  "Mueve el ratón por el escritorio (que se vea el cursor) y vuelve a medir.": ["Move the mouse around the desktop (with the cursor visible) and measure again.", "Mova o mouse pela área de trabalho (com o cursor visível) e meça de novo.", "Déplacez la souris sur le bureau (curseur visible) et mesurez à nouveau.", "Bewege die Maus über den Desktop (mit sichtbarem Zeiger) und miss erneut."],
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
