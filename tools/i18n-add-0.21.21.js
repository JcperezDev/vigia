'use strict';
// Novedades 0.21.21 (aviso de Smart App Control, «Medir otra vez»). Orden: inglés, portugués, francés, alemán.
// node.exe tools/i18n-add-0.21.21.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Aviso sobre el Control Inteligente de Aplicaciones": [
    "Heads-up about Smart App Control",
    "Aviso sobre o Controle Inteligente de Aplicativos",
    "Avertissement sur Smart App Control",
    "Hinweis zu Smart App Control"
  ],
  "Diagnóstico: cuando SmartScreen está apagado, VigiaPC dice dónde se enciende («Protección basada en reputación») y avisa de no encender «Control Inteligente de Aplicaciones»: bloquea VigiaPC, que aún no tiene firma de editor. El botón pasa a llamarse «Abrir Seguridad de Windows». Si ya lo encendiste y VigiaPC no abre, apágalo en Seguridad de Windows, dentro de «Control de aplicaciones y navegador».": [
    "Diagnostics: when SmartScreen is off, VigiaPC now says where to turn it on (“Reputation-based protection”) and warns you not to turn on “Smart App Control”: it blocks VigiaPC, which doesn't have a publisher signature yet. The button is now called “Open Windows Security”. If you already turned it on and VigiaPC won't open, turn it off in Windows Security, under “App & browser control”.",
    "Diagnóstico: quando o SmartScreen está desligado, o VigiaPC diz onde ele é ligado («Proteção baseada em reputação») e avisa para não ligar o «Controle Inteligente de Aplicativos»: ele bloqueia o VigiaPC, que ainda não tem assinatura de editor. O botão passa a se chamar «Abrir Segurança do Windows». Se você já o ligou e o VigiaPC não abre, desligue-o na Segurança do Windows, em «Controle de aplicativos e do navegador».",
    "Diagnostic : quand SmartScreen est désactivé, VigiaPC indique où l'activer (« Protection fondée sur la réputation ») et prévient de ne pas activer « Smart App Control » : il bloque VigiaPC, qui n'a pas encore de signature d'éditeur. Le bouton s'appelle désormais « Ouvrir Sécurité Windows ». Si vous l'avez déjà activé et que VigiaPC ne s'ouvre plus, désactivez-le dans Sécurité Windows, sous « Contrôle des applications et du navigateur ».",
    "Diagnose: Wenn SmartScreen aus ist, sagt VigiaPC jetzt, wo man es einschaltet („Zuverlässigkeitsbasierter Schutz“), und warnt davor, „Smart App Control“ einzuschalten: Es blockiert VigiaPC, das noch keine Herausgebersignatur hat. Die Schaltfläche heißt jetzt „Windows-Sicherheit öffnen“. Wenn du es schon eingeschaltet hast und VigiaPC nicht mehr startet, schalte es in der Windows-Sicherheit unter „App- & Browsersteuerung“ wieder aus."
  ],
  "Sugerencias: cuando los drivers ya están medidos y van bien, el botón dice «Medir otra vez» en vez de «Medir qué driver es».": [
    "Suggestions: once the drivers have been measured and are fine, the button says “Measure again” instead of “Find out which driver it is”.",
    "Sugestões: quando os drivers já foram medidos e estão bem, o botão diz «Medir de novo» em vez de «Medir qual driver é».",
    "Suggestions : une fois les pilotes mesurés et en bon état, le bouton indique « Mesurer à nouveau » au lieu de « Mesurer quel pilote c'est ».",
    "Vorschläge: Wenn die Treiber schon gemessen wurden und in Ordnung sind, steht auf der Schaltfläche „Erneut messen“ statt „Messen, welcher Treiber es ist“."
  ]
};
const known = new Set();
for (const v of JSON.parse(fs.readFileSync(path.join(dir, '../changelog.json'), 'utf8').replace(/^\ufeff/, ''))) { known.add(v.title); for (const it of v.items || []) known.add(it.text); }
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    if (!known.has(es)) { console.log('no está en changelog.json, se salta: ' + es.slice(0, 60)); continue; }
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(lang, n);
});
