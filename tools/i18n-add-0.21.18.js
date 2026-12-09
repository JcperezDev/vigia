'use strict';
// Novedades 0.21.18 (discos sin servicio, BIOS al máximo). node.exe tools/i18n-add-0.21.18.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Salud de discos sin servicio y BIOS al máximo": [
    "Drive health without the service, and BIOS maxed out",
    "Saúde dos discos sem o serviço e BIOS no máximo",
    "Santé des disques sans le service et BIOS au maximum",
    "Laufwerkszustand ohne Dienst und BIOS auf Maximum"
  ],
  "Discos: la salud y la temperatura de cada disco se leen directamente de Windows, aunque el servicio de sensores no esté activo y sin permisos de administrador. Distingue dos discos del mismo modelo y avisa si un disco informa de un fallo grave o de errores sin corregir.": [
    "Drives: each drive’s health and temperature are now read straight from Windows, even when the sensor service isn’t running and without administrator rights. It tells apart two drives of the same model and warns you if a drive reports a serious failure or uncorrected errors.",
    "Discos: a saúde e a temperatura de cada disco são lidas direto do Windows, mesmo que o serviço de sensores não esteja ativo e sem permissões de administrador. Diferencia dois discos do mesmo modelo e avisa se um disco informar uma falha grave ou erros não corrigidos.",
    "Disques : la santé et la température de chaque disque sont lues directement depuis Windows, même si le service de capteurs n’est pas actif et sans droits d’administrateur. Il distingue deux disques du même modèle et vous avertit si un disque signale une panne grave ou des erreurs non corrigées.",
    "Laufwerke: Zustand und Temperatur jedes Laufwerks werden direkt aus Windows gelesen, auch wenn der Sensordienst nicht läuft und ohne Administratorrechte. Zwei Laufwerke desselben Modells werden unterschieden, und du wirst gewarnt, wenn ein Laufwerk einen schweren Fehler oder nicht korrigierte Fehler meldet."
  ],
  "BIOS: «Dejarla al máximo» activa lo que da rendimiento sin overclock (perfil EXPO/XMP de la RAM, Resizable BAR, Above 4G y Memory Context Restore), con los riesgos explicados y una copia antes. Si tu placa no deja cambiarlo desde Windows, te dice la ruta exacta en la BIOS.": [
    "BIOS: “Max it out” turns on what gives performance without overclocking (the RAM’s EXPO/XMP profile, Resizable BAR, Above 4G and Memory Context Restore), with the risks explained and a backup first. If your board doesn’t allow changing it from Windows, it tells you the exact path in the BIOS.",
    "BIOS: «Deixar no máximo» ativa o que dá desempenho sem overclock (perfil EXPO/XMP da RAM, Resizable BAR, Above 4G e Memory Context Restore), com os riscos explicados e uma cópia antes. Se sua placa não deixar mudar pelo Windows, ele mostra o caminho exato na BIOS.",
    "BIOS : « Tout au maximum » active ce qui donne des performances sans overclocking (profil EXPO/XMP de la RAM, Resizable BAR, Above 4G et Memory Context Restore), avec les risques expliqués et une sauvegarde avant. Si votre carte mère ne permet pas de le changer depuis Windows, il vous indique le chemin exact dans le BIOS.",
    "BIOS: „Aufs Maximum“ aktiviert, was ohne Übertakten Leistung bringt (EXPO/XMP-Profil des RAM, Resizable BAR, Above 4G und Memory Context Restore), mit erklärten Risiken und vorher einer Sicherung. Lässt dein Mainboard das unter Windows nicht ändern, nennt es dir den genauen Pfad im BIOS."
  ],
  "BIOS: «Solo los que se pueden cambiar» viene marcado de entrada.": [
    "BIOS: “Only those that can be changed” is now checked by default.",
    "BIOS: «Só os que podem ser alterados» já vem marcado.",
    "BIOS : « Seulement ceux modifiables » est maintenant coché par défaut.",
    "BIOS: „Nur änderbare“ ist jetzt standardmäßig angehakt."
  ],
  "Sugerencias: avisa si una pantalla está enchufada a la placa base teniendo tarjeta gráfica, y te dice cómo pasarla a la tarjeta.": [
    "Suggestions: warns you if a monitor is plugged into the motherboard while you have a graphics card, and tells you how to move it to the card.",
    "Sugestões: avisa se uma tela está ligada na placa-mãe tendo placa de vídeo, e diz como passá-la para a placa de vídeo.",
    "Suggestions : vous avertit si un écran est branché sur la carte mère alors que vous avez une carte graphique, et vous dit comment le brancher sur la carte.",
    "Vorschläge: warnt dich, wenn ein Bildschirm am Mainboard steckt, obwohl du eine Grafikkarte hast, und sagt dir, wie du ihn an die Karte anschließt."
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
