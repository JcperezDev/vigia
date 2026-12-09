// Novedades de la 0.21.11 en en/pt/fr/de. Uso: node tools/i18n-add-02111.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  "Ventana sin pantalla en negro y discos sin avisos de Seguridad de Windows": ["Window no longer goes black, and disks without Windows Security alerts", "Janela sem tela preta e discos sem avisos da Segurança do Windows", "Fenêtre sans écran noir et disques sans alertes de Sécurité Windows", "Fenster ohne schwarzen Bildschirm und Laufwerke ohne Windows-Sicherheitswarnungen"],
  "Al volver a abrir Vigia estando minimizada (o con doble clic en el programa), la ventana ya no se queda en negro.": ["When you reopen Vigia while it's minimized (or double-click the program), the window no longer stays black.", "Ao reabrir o Vigia minimizado (ou com clique duplo no programa), a janela não fica mais preta.", "Quand vous rouvrez Vigia réduit (ou double-cliquez sur le programme), la fenêtre ne reste plus noire.", "Wenn du Vigia minimiert wieder öffnest (oder doppelt auf das Programm klickst), bleibt das Fenster nicht mehr schwarz."],
  "Con «Acceso controlado a carpetas» de Seguridad de Windows activo, Vigia ya no abre los discos y no sale el aviso «Acceso a memoria protegida bloqueado». La temperatura, las horas y el desgaste de los discos se leen de Windows.": ["With Windows Security's «Controlled folder access» turned on, Vigia no longer opens the disks and the «Protected memory access blocked» alert no longer appears. Disk temperature, hours and wear are read from Windows.", "Com o «Acesso controlado a pastas» da Segurança do Windows ativo, o Vigia não abre mais os discos e não aparece o aviso «Acesso à memória protegida bloqueado». A temperatura, as horas e o desgaste dos discos são lidos do Windows.", "Avec l’« Accès contrôlé aux dossiers » de Sécurité Windows activé, Vigia n’ouvre plus les disques et l’alerte « Accès à la mémoire protégée bloqué » n’apparaît plus. La température, les heures et l’usure des disques sont lues depuis Windows.", "Mit aktiviertem «Überwachter Ordnerzugriff» der Windows-Sicherheit öffnet Vigia die Laufwerke nicht mehr, und die Warnung «Zugriff auf geschützten Speicher blockiert» erscheint nicht mehr. Temperatur, Betriebsstunden und Abnutzung der Laufwerke werden von Windows gelesen."],
  "Monitor: con un solo módulo de RAM, el canal sale como «Un canal» aunque la placa no lo indique.": ["Monitor: with a single RAM module, the channel shows as «Single channel» even if the motherboard doesn't say so.", "Monitor: com um só módulo de RAM, o canal aparece como «Canal único» mesmo que a placa não informe.", "Moniteur : avec une seule barrette de RAM, le canal s’affiche comme « Canal unique » même si la carte mère ne l’indique pas.", "Monitor: Mit nur einem RAM-Modul wird der Kanal als «Single-Channel» angezeigt, auch wenn das Mainboard es nicht angibt."],
};
const langs = ['en', 'pt', 'fr', 'de'];
langs.forEach((l, i) => {
  const f = path.join(dir, l + '.json');
  const raw = fs.readFileSync(f, 'utf8');
  const bom = raw.charCodeAt(0) === 0xfeff;
  const j = JSON.parse(bom ? raw.slice(1) : raw);
  let n = 0;
  for (const [es, tr] of Object.entries(T)) { if (tr.length !== 4) throw new Error('faltan idiomas: ' + es); if (j[es] !== tr[i]) { j[es] = tr[i]; n++; } }
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + JSON.stringify(j));
  console.log(l, n);
});
