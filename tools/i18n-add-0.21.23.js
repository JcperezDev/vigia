'use strict';
// Novedades 0.21.23 (accesos del instalador, permisos explicados, Hyper-V con aviso, BIOS sin ruido).
// Orden: inglés, portugués, francés, alemán.
// node.exe tools/i18n-add-0.21.23.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "El acceso directo vuelve a su sitio, Hyper-V se apaga con aviso y la BIOS sin ruido": [
    "The shortcut is back where it belongs, Hyper-V can be turned off with a warning, and BIOS without the noise",
    "O atalho volta ao seu lugar, o Hyper-V se desliga com aviso e a BIOS sem ruído",
    "Le raccourci revient à sa place, Hyper-V se désactive avec un avertissement et le BIOS sans bruit",
    "Die Verknüpfung ist wieder da, Hyper-V lässt sich mit Hinweis ausschalten und das BIOS ohne Lärm"
  ],
  "Instalador: el acceso directo de Vigia vuelve al Escritorio y al menú Inicio. Al retirar el nombre antiguo, el instalador borraba el acceso que acababa de crear; ahora solo quita los de antes («VigiaPC») y únicamente si el nuevo ya quedó puesto.": [
    "Installer: the Vigia shortcut is back on the Desktop and in the Start menu. While retiring the old name, the installer was deleting the shortcut it had just created; now it only removes the old ones (“VigiaPC”), and only once the new one is in place.",
    "Instalador: o atalho do Vigia volta para a Área de trabalho e para o menu Iniciar. Ao retirar o nome antigo, o instalador apagava o atalho que tinha acabado de criar; agora só remove os de antes («VigiaPC») e apenas se o novo já estiver no lugar.",
    "Installateur : le raccourci de Vigia revient sur le Bureau et dans le menu Démarrer. En retirant l'ancien nom, l'installateur supprimait le raccourci qu'il venait de créer ; il n'enlève plus que les anciens (« VigiaPC »), et seulement si le nouveau est déjà en place.",
    "Installationsprogramm: Die Vigia-Verknüpfung ist wieder auf dem Desktop und im Startmenü. Beim Entfernen des alten Namens löschte das Installationsprogramm die Verknüpfung, die es gerade erstellt hatte; jetzt entfernt es nur die alten („VigiaPC“) und nur, wenn die neue schon da ist."
  ],
  "Instalador: cuando los permisos de la carpeta de Vigia no son de fiar, dice qué pasa, en qué carpeta y de qué cuenta, y lo repara él mismo cuando se puede, en vez de pararse con una etiqueta que no explicaba nada.": [
    "Installer: when the permissions on the Vigia folder can't be trusted, it now says what is wrong, in which folder and for which account, and repairs it itself when it can, instead of stopping with a label that explained nothing.",
    "Instalador: quando as permissões da pasta do Vigia não são confiáveis, ele diz o que acontece, em qual pasta e de qual conta, e conserta sozinho quando é possível, em vez de parar com um rótulo que não explicava nada.",
    "Installateur : quand les autorisations du dossier de Vigia ne sont pas fiables, il dit ce qui se passe, dans quel dossier et pour quel compte, et il le répare lui-même quand c'est possible, au lieu de s'arrêter sur une étiquette qui n'expliquait rien.",
    "Installationsprogramm: Wenn die Berechtigungen des Vigia-Ordners nicht vertrauenswürdig sind, sagt es jetzt, was los ist, in welchem Ordner und für welches Konto, und repariert es selbst, wenn es geht, statt mit einer Bezeichnung abzubrechen, die nichts erklärte."
  ],
  "Ajustes › Rendimiento: «Que Hyper-V no arranque con Windows». Con Hyper-V encendido el PC pierde algo de rendimiento, sobre todo en juegos. No desinstala nada, se deshace igual y pide reiniciar; y si usas máquinas virtuales, WSL, Docker, Entorno aislado o Android, o tienes la integridad de memoria encendida, Vigia no te deja apagarlo y te dice qué lo está usando.": [
    "Settings › Performance: “Stop Hyper-V from starting with Windows”. With Hyper-V on, the PC loses a bit of performance, especially in games. It uninstalls nothing, it can be undone the same way and needs a restart; and if you use virtual machines, WSL, Docker, Windows Sandbox or Android, or you have memory integrity on, Vigia won't let you turn it off and tells you what is using it.",
    "Ajustes › Desempenho: «Que o Hyper-V não inicie com o Windows». Com o Hyper-V ligado, o PC perde um pouco de desempenho, principalmente em jogos. Não desinstala nada, desfaz-se igual e pede para reiniciar; e se você usa máquinas virtuais, WSL, Docker, Sandbox ou Android, ou tem a integridade de memória ligada, o Vigia não deixa desligar e diz o que está usando.",
    "Réglages › Performances : « Empêcher Hyper-V de démarrer avec Windows ». Avec Hyper-V activé, le PC perd un peu de performances, surtout en jeu. Ça ne désinstalle rien, ça s'annule pareil et il faut redémarrer ; et si tu utilises des machines virtuelles, WSL, Docker, le bac à sable ou Android, ou si l'intégrité de la mémoire est activée, Vigia ne te laisse pas le désactiver et te dit ce qui l'utilise.",
    "Einstellungen › Leistung: „Hyper-V nicht mit Windows starten“. Mit eingeschaltetem Hyper-V verliert der PC etwas Leistung, besonders in Spielen. Es wird nichts deinstalliert, es lässt sich genauso rückgängig machen und braucht einen Neustart; und wenn du virtuelle Maschinen, WSL, Docker, Sandbox oder Android nutzt oder die Speicherintegrität eingeschaltet hast, lässt Vigia es nicht ausschalten und sagt dir, was ihn nutzt."
  ],
  "BIOS: fuera el ruido. Arriba queda lo que de verdad se puede hacer, las comprobaciones que ya están bien se recogen en una línea y la lista larga de ajustes de la placa se abre solo si la quieres ver.": [
    "BIOS: the noise is gone. What you can actually do stays at the top, the checks that are already fine fold into a single line, and the long list of motherboard settings opens only if you want to see it.",
    "BIOS: fora o ruído. Em cima fica o que realmente se pode fazer, as verificações que já estão bem ficam em uma linha e a lista longa de ajustes da placa só abre se você quiser ver.",
    "BIOS : fini le bruit. Ce qu'on peut vraiment faire reste en haut, les vérifications déjà correctes tiennent sur une seule ligne et la longue liste des réglages de la carte mère ne s'ouvre que si tu veux la voir.",
    "BIOS: Weg mit dem Lärm. Oben steht, was wirklich möglich ist, die Prüfungen, die schon in Ordnung sind, stehen in einer Zeile, und die lange Liste der Mainboard-Einstellungen öffnet sich nur, wenn du sie sehen willst."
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
