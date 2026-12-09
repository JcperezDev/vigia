'use strict';
// Seguridad: SmartScreen apagado ya no manda a «control de aplicaciones» sin avisar de Smart App Control.
// Orden: inglés, portugués, francés, alemán.
// node.exe tools/i18n-add-sac-aviso.js < /dev/null   (después de i18n-extract)
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Abrir Seguridad de Windows": ["Open Windows Security", "Abrir Segurança do Windows", "Ouvrir Sécurité Windows", "Windows-Sicherheit öffnen"],
  "Apagado: Windows no avisa antes de abrir programas descargados que no conoce. Se enciende en «Protección basada en reputación». No enciendas «Control Inteligente de Aplicaciones»: bloquea VigiaPC, que aún no tiene firma de editor.": [
    "Off: Windows doesn't warn before opening downloaded programs it doesn't recognise. Turn it on under “Reputation-based protection”. Don't turn on “Smart App Control”: it blocks VigiaPC, which doesn't have a publisher signature yet.",
    "Desligado: o Windows não avisa antes de abrir programas transferidos que não conhece. Liga-se em «Proteção baseada em reputação». Não ligue o «Controle Inteligente de Aplicativos»: ele bloqueia o VigiaPC, que ainda não tem assinatura de editor.",
    "Désactivé : Windows ne prévient pas avant d'ouvrir des programmes téléchargés qu'il ne connaît pas. Il s'active dans « Protection fondée sur la réputation ». N'activez pas « Smart App Control » : il bloque VigiaPC, qui n'a pas encore de signature d'éditeur.",
    "Aus: Windows warnt nicht, bevor heruntergeladene unbekannte Programme geöffnet werden. Einschalten unter „Zuverlässigkeitsbasierter Schutz“. „Smart App Control“ nicht einschalten: Es blockiert VigiaPC, das noch keine Herausgebersignatur hat."
  ],
};
const known = new Set(JSON.parse(fs.readFileSync(path.join(dir, 'strings.json'), 'utf8').replace(/^\ufeff/, '')));
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    if (!known.has(es)) { console.log('no está en strings.json:', es); continue; }
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(lang, n);
});
