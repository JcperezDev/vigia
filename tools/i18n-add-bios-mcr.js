'use strict';
// Textos de Memory Context Restore y Power Down Enable en BIOS. Orden: inglés, portugués, francés, alemán.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const same = s => [s, s, s, s];
const T = {
  'Memory Context Restore': same('Memory Context Restore'), 'Power Down Enable': same('Power Down Enable'),   // nombres de la BIOS: no se traducen
  'Solo se puede cambiar con EXPO activado.': ['Can only be changed with EXPO enabled.', 'Só pode ser alterado com o EXPO ativado.',
    'Ne peut être modifié qu’avec l’EXPO activé.', 'Lässt sich nur bei aktiviertem EXPO ändern.'],
  'Arranca más rápido porque no vuelve a probar la RAM cada vez. Con EXPO, en algunas placas el PC no arranca o se vuelve inestable: se arregla borrando la CMOS.': [
    'Boots faster because it does not test the RAM again every time. With EXPO, on some motherboards the PC fails to boot or becomes unstable: clearing the CMOS fixes it.',
    'Inicia mais rápido porque não testa a RAM de novo a cada vez. Com o EXPO, em algumas placas o PC não inicia ou fica instável: resolve-se limpando a CMOS.',
    'Démarre plus vite car la RAM n’est pas retestée à chaque fois. Avec l’EXPO, sur certaines cartes mères le PC ne démarre pas ou devient instable : effacer la CMOS règle le problème.',
    'Startet schneller, weil der RAM nicht jedes Mal neu getestet wird. Mit EXPO startet der PC auf manchen Mainboards nicht oder läuft instabil: Ein CMOS-Reset behebt das.'],
  'Ahorra algo de energía en la RAM, que responde un poco más lento.': ['Saves some power on the RAM, which responds a little slower.',
    'Economiza um pouco de energia na RAM, que responde um pouco mais devagar.', 'Économise un peu d’énergie sur la RAM, qui répond un peu plus lentement.',
    'Spart etwas Strom beim RAM, der dafür etwas langsamer reagiert.'],
};
const known = new Set(JSON.parse(fs.readFileSync(path.join(dir, 'strings.json'), 'utf8').replace(/^\ufeff/, '')));
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    if (!known.has(es)) continue;
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data)); console.log(lang, n);
});
