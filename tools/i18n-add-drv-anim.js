'use strict';
// Textos de la animación de Drivers mientras busca versiones nuevas.
// Orden: inglés, portugués, francés, alemán. Solo añade claves que falten: las que ya tienen traducción no se tocan.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Buscando drivers nuevos…": ["Looking for new drivers…", "Procurando drivers novos…", "Recherche de nouveaux pilotes…", "Suche nach neuen Treibern…"],
  "Gráfica · chipset · webs de NVIDIA y AMD": ["Graphics · chipset · NVIDIA and AMD websites", "Placa de vídeo · chipset · sites da NVIDIA e da AMD", "Carte graphique · chipset · sites de NVIDIA et AMD", "Grafikkarte · Chipsatz · Websites von NVIDIA und AMD"],
  "Se compara tu versión con la última publicada. No se instala nada.": ["Your version is compared with the latest one published. Nothing gets installed.", "Sua versão é comparada com a última publicada. Nada é instalado.", "Votre version est comparée à la dernière publiée. Rien n’est installé.", "Deine Version wird mit der neuesten veröffentlichten verglichen. Es wird nichts installiert."],
};
const known = new Set(JSON.parse(fs.readFileSync(path.join(dir, 'strings.json'), 'utf8').replace(/^\ufeff/, '')));
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    if (!known.has(es)) { console.log('no está en strings.json:', es); continue; }
    if (data[es]) continue;
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data)); console.log(lang, n);
});
