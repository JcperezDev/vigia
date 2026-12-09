// Novedades de 0.21.4 en en/pt/fr/de (mismo formato que i18n-add-0212.js). Uso: node tools/i18n-add-0214.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  "Instalar sin sustos": ["Installing without scares", "Instalar sem sustos", "Installer sans frayeur", "Installieren ohne Schreck"],
  "Puente ya no usa herramientas ocultas de Windows (sc.exe, PowerShell, cmd.exe) para instalar el servicio de sensores, crear los accesos directos ni borrarse al desinstalar: ahora usa directamente las funciones de Windows. Es lo que con más probabilidad hizo saltar una alerta de Defender en un equipo.": ["Puente no longer uses hidden Windows tools (sc.exe, PowerShell, cmd.exe) to install the sensor service, create shortcuts or delete itself when uninstalling: it now calls Windows functions directly. That is the most likely reason Defender raised an alert on one PC.", "O Puente não usa mais ferramentas ocultas do Windows (sc.exe, PowerShell, cmd.exe) para instalar o serviço de sensores, criar os atalhos ou se apagar ao desinstalar: agora usa direto as funções do Windows. É o que mais provavelmente fez o Defender dar um alerta em um PC.", "Puente n'utilise plus d'outils Windows cachés (sc.exe, PowerShell, cmd.exe) pour installer le service des capteurs, créer les raccourcis ou s'effacer à la désinstallation : il appelle directement les fonctions de Windows. C'est la cause la plus probable d'une alerte Defender sur un PC.", "Puente nutzt keine versteckten Windows-Werkzeuge (sc.exe, PowerShell, cmd.exe) mehr, um den Sensordienst zu installieren, Verknüpfungen anzulegen oder sich beim Deinstallieren zu löschen: Es ruft jetzt direkt Windows-Funktionen auf. Das hat am wahrscheinlichsten eine Defender-Warnung auf einem PC ausgelöst."],
  "Juegos: el modo juego se lee del interruptor de Configuración de Windows 11. Antes podía decir «Apagado» aunque lo tuvieras encendido.": ["Games: Game Mode is read from the Windows 11 Settings switch. Before, it could say \"Off\" even when it was on.", "Jogos: o modo de jogo é lido do botão das Configurações do Windows 11. Antes podia dizer «Desligado» mesmo ligado.", "Jeux : le mode Jeu est lu depuis l'interrupteur des Paramètres de Windows 11. Avant, il pouvait afficher « Désactivé » alors qu'il était activé.", "Spiele: Der Spielmodus wird jetzt vom Schalter in den Windows-11-Einstellungen gelesen. Vorher konnte „Aus“ dastehen, obwohl er an war."],
  "Juegos: si el plan «Vigia» está creado pero Windows usa otro, Vigia te lo dice y lo vuelve a poner sin crear uno nuevo.": ["Games: if the «Vigia» plan exists but Windows is using another one, Vigia tells you and switches back to it without creating a new one.", "Jogos: se o plano «Vigia» existe mas o Windows usa outro, o Vigia avisa e volta a ele sem criar um novo.", "Jeux : si le mode « Vigia » existe mais que Windows en utilise un autre, Vigia te le dit et le remet sans en créer un nouveau.", "Spiele: Wenn der Plan „Vigia“ existiert, Windows aber einen anderen nutzt, sagt Vigia es dir und stellt ihn wieder ein, ohne einen neuen anzulegen."],
  "El nombre se escribe «Vigia», sin tilde, en toda la app, el instalador y el fondo de pantalla.": ["The name is now written «Vigia», without the accent, across the app, the installer and the wallpaper.", "O nome agora se escreve «Vigia», sem acento, em todo o app, no instalador e no papel de parede.", "Le nom s'écrit désormais « Vigia », sans accent, dans toute l'appli, l'installateur et le fond d'écran.", "Der Name wird jetzt „Vigia“ geschrieben, ohne Akzent, in der ganzen App, im Installer und im Hintergrundbild."],
  "Apoya: ahora se dona con PayPal, con tarjeta o con cuenta de PayPal.": ["Support: donations now go through PayPal, by card or PayPal account.", "Apoie: agora se doa pelo PayPal, com cartão ou conta PayPal.", "Soutenir : les dons passent maintenant par PayPal, par carte ou compte PayPal.", "Unterstützen: Spenden laufen jetzt über PayPal, per Karte oder PayPal-Konto."],
};
const langs = ['en', 'pt', 'fr', 'de'];
for (const [i, lang] of langs.entries()) {
  const f = path.join(dir, `${lang}.json`);
  const raw = fs.readFileSync(f, 'utf8');
  const bom = raw.charCodeAt(0) === 0xfeff;
  const d = JSON.parse(bom ? raw.slice(1) : raw);
  let added = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw new Error(`faltan idiomas: ${es}`);
    if (d[es] !== tr[i]) { d[es] = tr[i]; added++; }
  }
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + JSON.stringify(d));
  console.log(`${lang}: +${added}`);
}
