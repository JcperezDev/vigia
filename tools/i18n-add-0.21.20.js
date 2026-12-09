'use strict';
// Novedades 0.21.20 (nombre nuevo: VigiaPC). node.exe tools/i18n-add-0.21.20.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Nuevo nombre: VigiaPC": [
    "New name: VigiaPC",
    "Novo nome: VigiaPC",
    "Nouveau nom : VigiaPC",
    "Neuer Name: VigiaPC"
  ],
  "Nombre: el programa pasa a llamarse VigiaPC, igual que su página (vigiapc.vercel.app), para que sea más fácil de encontrar. Lo verás en la ventana, los avisos, el instalador y el menú Inicio. Tus ajustes, tus copias y la carpeta donde está instalado no cambian.": [
    "Name: the program is now called VigiaPC, like its website (vigiapc.vercel.app), so it's easier to find. You'll see it in the window, the notifications, the installer and the Start menu. Your settings, your backups and the folder where it's installed don't change.",
    "Nome: o programa passa a se chamar VigiaPC, igual ao site (vigiapc.vercel.app), para ficar mais fácil de encontrar. Você vai ver isso na janela, nos avisos, no instalador e no menu Iniciar. Seus ajustes, suas cópias e a pasta onde está instalado não mudam.",
    "Nom : le programme s’appelle désormais VigiaPC, comme son site (vigiapc.vercel.app), pour être plus facile à trouver. Vous le verrez dans la fenêtre, les notifications, l’installateur et le menu Démarrer. Vos réglages, vos sauvegardes et le dossier d’installation ne changent pas.",
    "Name: Das Programm heißt jetzt VigiaPC, wie seine Website (vigiapc.vercel.app), damit es leichter zu finden ist. Du siehst das im Fenster, in den Hinweisen, im Installer und im Startmenü. Deine Einstellungen, deine Sicherungen und der Installationsordner ändern sich nicht."
  ],
  "Instalador: los accesos del Escritorio y del menú Inicio pasan a llamarse «VigiaPC» e «Instalador de VigiaPC», y los de antes se quitan solos. En Aplicaciones instaladas también sale como VigiaPC. Si lo tenías anclado a Inicio y el anclado desaparece, vuelve a anclarlo.": [
    "Installer: the Desktop and Start menu shortcuts are now called “VigiaPC” and “VigiaPC Installer”, and the old ones are removed automatically. It also shows as VigiaPC in Installed apps. If you had it pinned to Start and the pin disappears, pin it again.",
    "Instalador: os atalhos da Área de Trabalho e do menu Iniciar passam a se chamar «VigiaPC» e «Instalador do VigiaPC», e os antigos são removidos sozinhos. Em Aplicativos instalados também aparece como VigiaPC. Se você o tinha fixado no Iniciar e o fixado sumir, fixe de novo.",
    "Installateur : les raccourcis du Bureau et du menu Démarrer s’appellent désormais « VigiaPC » et « Installateur de VigiaPC », et les anciens sont retirés automatiquement. Dans Applications installées, il apparaît aussi comme VigiaPC. Si vous l’aviez épinglé au menu Démarrer et que l’épingle disparaît, épinglez-le de nouveau.",
    "Installer: Die Verknüpfungen auf dem Desktop und im Startmenü heißen jetzt „VigiaPC“ und „VigiaPC-Installer“, die alten werden automatisch entfernt. Unter Installierte Apps steht es ebenfalls als VigiaPC. Falls du es an Start angeheftet hattest und die Kachel verschwindet, hefte es neu an."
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
