'use strict';
// Novedades 0.21.27. Orden: inglés, portugués, francés, alemán.
// node.exe tools/i18n-add-0.21.27.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "La protección del sistema se activa sola y la cámara apagada ya no sale como avería": [
    "System protection turns on by itself, and a camera that's switched off no longer shows up as a fault",
    "A proteção do sistema é ativada sozinha e a câmera desligada não aparece mais como defeito",
    "La protection du système s’active toute seule et une caméra éteinte n’apparaît plus comme une panne",
    "Der Computerschutz wird automatisch aktiviert, und eine ausgeschaltete Kamera erscheint nicht mehr als Defekt"
  ],
  "Drivers: si la protección del sistema estaba apagada en C:, «Actualizar» se paraba y te mandaba a activarla a mano. Ahora Vigia la activa sola, crea el punto de restauración y sigue. Lo mismo con «Crear punto de restauración». Windows reserva para los puntos hasta un 5 % del disco (10 GB como mucho) y borra los viejos solo. Si una directiva del equipo (trabajo o escuela) la apaga, Vigia no la cambia.": [
    "Drivers: if System protection was off on C:, “Update” stopped and sent you to turn it on by hand. Now Vigia turns it on by itself, creates the restore point and carries on. The same goes for “Create restore point”. Windows sets aside up to 5% of the disk for restore points (10 GB at most) and deletes old ones by itself. If a policy on the PC (work or school) turns it off, Vigia doesn’t change it.",
    "Drivers: se a proteção do sistema estava desativada em C:, «Atualizar» parava e mandava você ativá-la à mão. Agora o Vigia a ativa sozinho, cria o ponto de restauração e continua. O mesmo vale para «Criar ponto de restauração». O Windows reserva para os pontos até 5 % do disco (10 GB no máximo) e apaga os antigos sozinho. Se uma política do computador (trabalho ou escola) a desativar, o Vigia não a altera.",
    "Pilotes : si la protection du système était désactivée sur C:, «Actualiser» s’arrêtait et vous demandait de l’activer à la main. Maintenant Vigia l’active tout seul, crée le point de restauration et continue. Pareil pour «Créer un point de restauration». Windows réserve aux points jusqu’à 5 % du disque (10 Go au maximum) et supprime les anciens tout seul. Si une stratégie du PC (travail ou école) la désactive, Vigia ne la modifie pas.",
    "Treiber: War der Computerschutz auf C: aus, hielt «Aktualisieren» an und schickte dich, ihn von Hand einzuschalten. Jetzt schaltet Vigia ihn selbst ein, erstellt den Wiederherstellungspunkt und macht weiter. Genauso bei «Wiederherstellungspunkt erstellen». Windows reserviert für die Punkte bis zu 5 % des Laufwerks (höchstens 10 GB) und löscht alte selbst. Schaltet eine Richtlinie des PCs (Arbeit oder Schule) ihn aus, ändert Vigia ihn nicht."
  ],
  "Sugerencias: si Windows no ve la cámara del portátil, ya no sale en «Para arreglar»: casi siempre está apagada con su tecla, no es una avería. Vigia te dice qué tecla es según la marca (MSI, ASUS, Lenovo) y el botón «Buscar la cámara otra vez» comprueba si Windows ya la ve.": [
    "Suggestions: if Windows doesn't see the laptop's camera, it no longer shows up under “To fix”: it's almost always switched off with its key, not broken. Vigia tells you which key it is for your brand (MSI, ASUS, Lenovo), and the “Look for the camera again” button checks whether Windows sees it now.",
    "Sugestões: se o Windows não vê a câmera do notebook, ela não aparece mais em «Para corrigir»: quase sempre está desligada pela tecla dela, não é defeito. O Vigia diz qual é a tecla conforme a marca (MSI, ASUS, Lenovo) e o botão «Procurar a câmera de novo» confere se o Windows já a vê.",
    "Suggestions : si Windows ne voit pas la caméra du portable, elle n’apparaît plus dans «À corriger» : elle est presque toujours éteinte avec sa touche, ce n’est pas une panne. Vigia vous indique quelle touche selon la marque (MSI, ASUS, Lenovo), et le bouton «Rechercher la caméra à nouveau» vérifie si Windows la voit maintenant.",
    "Vorschläge: Sieht Windows die Kamera des Laptops nicht, erscheint sie nicht mehr unter «Zu beheben»: Meist ist sie nur mit ihrer Taste ausgeschaltet und nicht defekt. Vigia sagt dir, welche Taste es je nach Marke ist (MSI, ASUS, Lenovo), und die Schaltfläche «Kamera erneut suchen» prüft, ob Windows sie jetzt sieht."
  ],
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
