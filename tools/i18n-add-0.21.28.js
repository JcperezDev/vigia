'use strict';
// Novedades 0.21.28. Orden: inglés, portugués, francés, alemán.
// node.exe tools/i18n-add-0.21.28.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Al iniciar Windows, Vigia te avisa con «Reiniciar para actualizar»": [
    "When Windows starts, Vigia asks you to «Restart to update»",
    "Ao iniciar o Windows, o Vigia avisa com «Reiniciar para atualizar»",
    "Au démarrage de Windows, Vigia te propose « Redémarrer pour mettre à jour »",
    "Beim Start von Windows fragt Vigia: „Neu starten zum Aktualisieren“"
  ],
  "Actualizaciones: si al iniciar Windows hay una versión nueva, sale la ventana «Reiniciar para actualizar» (como la de Bitwarden). «Reiniciar» actualiza Vigia y la vuelve a abrir; «Más tarde» la deja para el próximo arranque. Con un juego o un vídeo a pantalla completa espera a que termines.": [
    "Updates: if there is a new version when Windows starts, the «Restart to update» window appears (like Bitwarden's). «Restart» updates Vigia and opens it again; «Later» leaves it for the next startup. If a game or video is in full screen, it waits until you are done.",
    "Atualizações: se houver uma versão nova ao iniciar o Windows, aparece a janela «Reiniciar para atualizar» (como a do Bitwarden). «Reiniciar» atualiza o Vigia e o abre de novo; «Mais tarde» deixa para a próxima inicialização. Com um jogo ou vídeo em tela cheia, espera você terminar.",
    "Mises à jour : si une nouvelle version est disponible au démarrage de Windows, la fenêtre « Redémarrer pour mettre à jour » s'affiche (comme celle de Bitwarden). « Redémarrer » met Vigia à jour et la rouvre ; « Plus tard » attend le prochain démarrage. Avec un jeu ou une vidéo en plein écran, elle attend que tu aies fini.",
    "Updates: Gibt es beim Start von Windows eine neue Version, erscheint das Fenster „Neu starten zum Aktualisieren“ (wie bei Bitwarden). „Neu starten“ aktualisiert Vigia und öffnet sie wieder; „Später“ wartet bis zum nächsten Start. Läuft ein Spiel oder Video im Vollbild, wartet es, bis du fertig bist."
  ],
  "Modo simple: debajo de «¿Cuáles apps de Windows usas?» explica por qué solo salen algunas (las que Vigia sabe quitar sin riesgo y tienes instaladas) y lleva a Apps de Windows para ver todo lo demás.": [
    "Simple mode: under «Which Windows apps do you use?» it explains why only some show up (the ones you have installed and Vigia knows how to remove safely) and takes you to Windows apps to see everything else.",
    "Modo simples: abaixo de «Quais apps do Windows você usa?» explica por que só aparecem algumas (as que você tem instaladas e que o Vigia sabe remover sem risco) e leva a Apps do Windows para ver todo o resto.",
    "Mode simple : sous « Quelles applis Windows tu utilises ? », il explique pourquoi seules certaines apparaissent (celles que tu as installées et que Vigia sait retirer sans risque) et mène à Apps Windows pour voir tout le reste.",
    "Einfacher Modus: Unter „Welche Windows-Apps nutzt du?“ steht jetzt, warum nur einige erscheinen (die installierten, die Vigia gefahrlos entfernen kann), mit Link zu Windows-Apps für alles andere."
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
