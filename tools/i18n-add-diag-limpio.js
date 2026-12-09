'use strict';
// Diagnóstico: resumen arriba y lo demás plegado. Orden: inglés, portugués, francés, alemán.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  '{0} cosas para revisar': ['{0} things to check', '{0} coisas para verificar', '{0} points à vérifier', '{0} Punkte zu prüfen'],
  '1 cosa para revisar': ['1 thing to check', '1 coisa para verificar', '1 point à vérifier', '1 Punkt zu prüfen'],
  'Eventos y seguridad de Windows. Solo lectura.': ['Windows events and security. Read-only.', 'Eventos e segurança do Windows. Somente leitura.', 'Événements et sécurité de Windows. Lecture seule.', 'Windows-Ereignisse und -Sicherheit. Nur Lesen.'],
  '{0} comprobaciones sin problemas': ['{0} checks without problems', '{0} verificações sem problemas', '{0} vérifications sans problème', '{0} Prüfungen ohne Probleme'],
  '1 comprobación sin problemas': ['1 check without problems', '1 verificação sem problemas', '1 vérification sans problème', '1 Prüfung ohne Probleme'],
  'Firewall': ['Firewall', 'Firewall', 'Pare-feu', 'Firewall'],
  'Más detalles': ['More details', 'Mais detalhes', 'Plus de détails', 'Mehr Details'],
  'Todo en orden': ['All good', 'Tudo em ordem', 'Tout est en ordre', 'Alles in Ordnung'],
  'Últimos {0} días · {1} · encendido hace {2} · revisado a las {3}': ['Last {0} days · {1} · on for {2} · checked at {3}', 'Últimos {0} dias · {1} · ligado há {2} · verificado às {3}', '{0} derniers jours · {1} · allumé depuis {2} · vérifié à {3}', 'Letzte {0} Tage · {1} · an seit {2} · geprüft um {3}'],
  'Vigia la vuelve a encender guardando antes una copia.': ['Vigia turns it back on, saving a backup first.', 'O Vigia volta a ligá-la, guardando antes uma cópia.', 'Vigia la réactive en enregistrant d\'abord une copie.', 'Vigia schaltet ihn wieder ein und speichert vorher eine Kopie.'],
};
const strings = new Set(JSON.parse(fs.readFileSync(path.join(dir, 'strings.json'), 'utf8').replace(/^\ufeff/, '')));
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    if (!strings.has(es)) { console.log('no está en strings.json:', es); continue; }
    if (data[es]) continue;
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data)); console.log(lang, n);
});
