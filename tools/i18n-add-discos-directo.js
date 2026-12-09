'use strict';
// Avisos de Salud de discos que da el propio disco, leídos sin servicio ni permisos (DiskDirect.cs).
// Orden: inglés, portugués, francés, alemán. Solo añade claves que falten: las que ya tienen traducción no se tocan.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  'El disco se puso en solo lectura para proteger los datos. Copia lo importante.': ['The disk switched itself to read-only to protect your data. Copy what matters.', 'O disco passou para somente leitura para proteger os dados. Copie o que for importante.', 'Le disque est passé en lecture seule pour protéger les données. Copiez ce qui compte.', 'Der Datenträger hat sich zum Schutz der Daten schreibgeschützt. Sichere das Wichtigste.'],
  'El propio disco avisa de que su fiabilidad bajó por errores internos. Copia lo importante.': ['The disk itself reports lower reliability due to internal errors. Copy what matters.', 'O próprio disco avisa que a confiabilidade caiu por erros internos. Copie o que for importante.', 'Le disque signale lui-même une fiabilité réduite à cause d’erreurs internes. Copiez ce qui compte.', 'Der Datenträger meldet selbst eine gesunkene Zuverlässigkeit durch interne Fehler. Sichere das Wichtigste.'],
  'El propio disco avisa de temperatura fuera de lo normal.': ['The disk itself reports an abnormal temperature.', 'O próprio disco avisa de temperatura fora do normal.', 'Le disque signale lui-même une température anormale.', 'Der Datenträger meldet selbst eine ungewöhnliche Temperatur.'],
  'Errores de datos que el disco no pudo corregir: {0}.': ['Data errors the disk could not correct: {0}.', 'Erros de dados que o disco não conseguiu corrigir: {0}.', 'Erreurs de données que le disque n’a pas pu corriger : {0}.', 'Datenfehler, die der Datenträger nicht korrigieren konnte: {0}.'],
  'Falló la protección de la memoria interna del disco.': ['The protection of the disk’s internal memory failed.', 'Falhou a proteção da memória interna do disco.', 'La protection de la mémoire interne du disque a échoué.', 'Der Schutz des internen Speichers des Datenträgers ist ausgefallen.'],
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
