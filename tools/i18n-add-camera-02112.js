// Textos de cámara: español, inglés, portugués, francés y alemán.
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const rows = [
['Abre el Administrador de dispositivos y habilítala si quieres usarla. Vigia no la habilita por ti.', 'Open Device Manager and enable it if you want to use it. Vigia does not enable it for you.', 'Abra o Gerenciador de Dispositivos e ative a câmera se quiser usá-la. O Vigia não a ativa por você.', 'Ouvrez le Gestionnaire de périphériques et activez-la si vous souhaitez l’utiliser. Vigia ne l’active pas à votre place.', 'Öffne den Geräte-Manager und aktiviere sie, wenn du sie nutzen möchtest. Vigia aktiviert sie nicht für dich.'],
['Abre Privacidad de la cámara y revisa el permiso si quieres usarla.', 'Open camera privacy settings and check the permission if you want to use it.', 'Abra a privacidade da câmera e confira a permissão se quiser usá-la.', 'Ouvrez les paramètres de confidentialité de la caméra et vérifiez l’autorisation pour l’utiliser.', 'Öffne die Kamera-Datenschutzeinstellungen und prüfe die Berechtigung, wenn du sie nutzen möchtest.'],
['Abrir Privacidad de la cámara', 'Open camera privacy settings', 'Abrir privacidade da câmera', 'Ouvrir la confidentialité de la caméra', 'Kamera-Datenschutz öffnen'],
['Antes de pensar en avería, revisa primero estas opciones.', 'Before assuming a hardware fault, check these options first.', 'Antes de pensar em defeito, confira estas opções.', 'Avant de penser à une panne, vérifiez ces options.', 'Prüfe zuerst diese Möglichkeiten, bevor du einen Defekt vermutest.'],
['Busca el driver en las actualizaciones opcionales de Windows.', 'Look for the driver in Windows optional updates.', 'Procure o driver nas atualizações opcionais do Windows.', 'Cherchez le pilote dans les mises à jour facultatives de Windows.', 'Suche den Treiber in den optionalen Windows-Updates.'],
['Cámara presente sin error', 'Camera present without an error', 'Câmera presente sem erro', 'Caméra présente sans erreur', 'Kamera ohne Fehler vorhanden'],
['Cámara: {0}', 'Camera: {0}', 'Câmera: {0}', 'Caméra : {0}', 'Kamera: {0}'],
['Cámaras presentes: 0', 'Cameras present: 0', 'Câmeras presentes: 0', 'Caméras présentes : 0', 'Vorhandene Kameras: 0'],
['Código del dispositivo: {0}', 'Device code: {0}', 'Código do dispositivo: {0}', 'Code du périphérique : {0}', 'Gerätecode: {0}'],
['Deny', 'Deny', 'Deny', 'Deny', 'Deny'],
['Value', 'Value', 'Value', 'Value', 'Value'],
['Faltan datos de Windows para completar esta revisión.', 'Windows data is missing to complete this review.', 'Faltam dados do Windows para concluir esta revisão.', 'Des données Windows manquent pour terminer cette vérification.', 'Zum Abschluss dieser Prüfung fehlen Windows-Daten.'],
['La cámara aparece sin errores', 'The camera appears without errors', 'A câmera aparece sem erros', 'La caméra apparaît sans erreur', 'Die Kamera wird ohne Fehler angezeigt'],
['La cámara da error (código {0})', 'The camera reports an error (code {0})', 'A câmera apresenta erro (código {0})', 'La caméra signale une erreur (code {0})', 'Die Kamera meldet einen Fehler (Code {0})'],
['La cámara está deshabilitada en Windows', 'The camera is disabled in Windows', 'A câmera está desativada no Windows', 'La caméra est désactivée dans Windows', 'Die Kamera ist in Windows deaktiviert'],
['La cámara está sin driver', 'The camera has no driver', 'A câmera está sem driver', 'La caméra n’a pas de pilote', 'Für die Kamera fehlt der Treiber'],
['Mira si tu laptop tiene tecla (Fn+F…) o interruptor/tapa que la apaga.', 'Check whether your laptop has a key (Fn+F…) or a switch/cover that turns it off.', 'Veja se o notebook tem uma tecla (Fn+F…) ou um interruptor/tampa que a desliga.', 'Vérifiez si le portable possède une touche (Fn+F…) ou un interrupteur/cache qui la désactive.', 'Prüfe, ob dein Laptop eine Taste (Fn+F…) oder einen Schalter beziehungsweise eine Abdeckung zum Ausschalten hat.'],
['No pude revisar la cámara', 'I could not check the camera', 'Não consegui verificar a câmera', 'Impossible de vérifier la caméra', 'Die Kamera konnte nicht geprüft werden'],
['Permiso de cámara del usuario: {0}', 'User camera permission: {0}', 'Permissão de câmera do usuário: {0}', 'Autorisation caméra de l’utilisateur : {0}', 'Kameraberechtigung des Benutzers: {0}'],
['Permiso global de cámara: {0}', 'Global camera permission: {0}', 'Permissão global de câmera: {0}', 'Autorisation globale de la caméra : {0}', 'Globale Kameraberechtigung: {0}'],
['Prueba actualizar o reinstalar el driver desde las actualizaciones opcionales.', 'Try updating or reinstalling the driver through optional updates.', 'Tente atualizar ou reinstalar o driver pelas atualizações opcionais.', 'Essayez de mettre à jour ou de réinstaller le pilote depuis les mises à jour facultatives.', 'Versuche, den Treiber über die optionalen Updates zu aktualisieren oder neu zu installieren.'],
['Revisa en la BIOS si la cámara está deshabilitada. Vigia no toca la BIOS, solo te lo dice.', 'Check in the BIOS whether the camera is disabled. Vigia does not touch the BIOS; it only tells you about this option.', 'Confira na BIOS se a câmera está desativada. O Vigia não mexe na BIOS, só informa essa opção.', 'Vérifiez dans le BIOS si la caméra est désactivée. Vigia ne touche pas au BIOS, il vous indique seulement cette possibilité.', 'Prüfe im BIOS, ob die Kamera deaktiviert ist. Vigia verändert das BIOS nicht und weist nur auf diese Möglichkeit hin.'],
['Si después sigue sin aparecer en el Administrador de dispositivos, lo más probable es el cable interno (flex) suelto o roto, o la cámara dañada: eso lo arregla un técnico.', 'If it still does not appear in Device Manager afterwards, the most likely cause is a loose or broken internal ribbon cable, or a faulty camera: a technician can fix that.', 'Se depois ela continuar sem aparecer no Gerenciador de Dispositivos, o mais provável é um cabo interno (flat) solto ou rompido, ou a câmera danificada: um técnico resolve isso.', 'Si elle n’apparaît toujours pas dans le Gestionnaire de périphériques, la cause la plus probable est une nappe interne débranchée ou abîmée, ou une caméra défectueuse : un technicien peut réparer cela.', 'Wenn sie danach weiterhin nicht im Geräte-Manager erscheint, ist die wahrscheinlichste Ursache ein loses oder defektes internes Flachbandkabel oder eine beschädigte Kamera. Das kann eine Fachkraft reparieren.'],
['Tipos de chasis: {0}', 'Chassis types: {0}', 'Tipos de gabinete: {0}', 'Types de châssis : {0}', 'Gehäusetypen: {0}'],
['Windows la ve sin error y el permiso general no está bloqueado. Esto no prueba la imagen ni las apps.', 'Windows detects it without an error and general access is not blocked. This does not test the picture or apps.', 'O Windows a detecta sem erro e o acesso geral não está bloqueado. Isso não testa a imagem nem os aplicativos.', 'Windows la détecte sans erreur et l’accès général n’est pas bloqué. Cela ne teste ni l’image ni les applications.', 'Windows erkennt sie ohne Fehler und der allgemeine Zugriff ist nicht gesperrt. Bild und Apps werden damit nicht getestet.'],
['Windows no ve ninguna cámara', 'Windows does not detect any camera', 'O Windows não detecta nenhuma câmera', 'Windows ne détecte aucune caméra', 'Windows erkennt keine Kamera'],
['Windows tiene bloqueado el acceso a la cámara', 'Windows is blocking camera access', 'O Windows está bloqueando o acesso à câmera', 'Windows bloque l’accès à la caméra', 'Windows blockiert den Kamerazugriff'],
];
for (const [i, lang] of ['en', 'pt', 'fr', 'de'].entries()) {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const row of rows) data[row[0]] = row[i + 1];
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(lang, rows.length);
}
