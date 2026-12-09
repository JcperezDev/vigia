'use strict';
// Novedades 0.21.17 (aviso de versión nueva, instalador). node.exe tools/i18n-add-0.21.17.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Aviso de versión nueva e instalador más claro": [
    "New-version notice and a clearer installer",
    "Aviso de versão nova e instalador mais claro",
    "Avis de nouvelle version et installateur plus clair",
    "Hinweis auf neue Version und klarerer Installer"],
  "Al iniciar Windows, si hay una versión nueva de Vigia te sale un aviso de Windows. Tócalo y se abre Novedades con el botón «Actualizar»; no se baja nada solo. Si estás en un juego a pantalla completa, espera a que termines.": [
    "When Windows starts and a new version of Vigia is out, you get a Windows notification. Click it and What’s new opens with the “Update” button; nothing downloads on its own. If you’re in a full-screen game, it waits until you’re done.",
    "Ao iniciar o Windows, se houver uma versão nova do Vigia, aparece um aviso do Windows. Toque nele e as Novidades abrem com o botão «Atualizar»; nada é baixado sozinho. Se você estiver num jogo em tela cheia, ele espera você terminar.",
    "Au démarrage de Windows, si une nouvelle version de Vigia est sortie, une notification Windows s’affiche. Cliquez dessus et les Nouveautés s’ouvrent avec le bouton « Actualiser » ; rien ne se télécharge tout seul. Si vous êtes dans un jeu en plein écran, elle attend que vous ayez fini.",
    "Beim Start von Windows erscheint eine Windows-Benachrichtigung, wenn es eine neue Version von Vigia gibt. Klick darauf und die Neuigkeiten öffnen sich mit der Schaltfläche „Aktualisieren“; nichts wird von selbst heruntergeladen. Bist du in einem Spiel im Vollbild, wartet sie, bis du fertig bist."],
  "Instalador: si el antivirus quita o bloquea un archivo al instalar, ahora dice cuál y qué hacer, en vez de un error de Windows en inglés, y no deja la instalación a medias. También espera más al primer arranque de Vigia, que el antivirus puede frenar.": [
    "Installer: if your antivirus removes or blocks a file during install, it now says which one and what to do, instead of a raw Windows error, and it doesn’t leave the install half done. It also waits longer for Vigia’s first start, which the antivirus can slow down.",
    "Instalador: se o antivírus remover ou bloquear um arquivo ao instalar, agora ele diz qual e o que fazer, em vez de um erro do Windows em inglês, e não deixa a instalação pela metade. Também espera mais na primeira abertura do Vigia, que o antivírus pode atrasar.",
    "Installateur : si l’antivirus supprime ou bloque un fichier pendant l’installation, il indique maintenant lequel et quoi faire, au lieu d’une erreur Windows en anglais, et ne laisse pas l’installation à moitié faite. Il attend aussi plus longtemps le premier démarrage de Vigia, que l’antivirus peut ralentir.",
    "Installer: Wenn der Virenschutz beim Installieren eine Datei entfernt oder blockiert, sagt er jetzt welche und was zu tun ist, statt eines englischen Windows-Fehlers, und lässt die Installation nicht halb fertig. Außerdem wartet er länger auf den ersten Start von Vigia, den der Virenschutz bremsen kann."],
  "Instalador: ya no se para con un error si quedaron restos de una desinstalación anterior; instala encima.": [
    "Installer: it no longer stops with an error when leftovers from an earlier uninstall remain; it installs over them.",
    "Instalador: já não para com um erro se ficaram restos de uma desinstalação anterior; instala por cima.",
    "Installateur : il ne s’arrête plus sur une erreur s’il reste des restes d’une désinstallation précédente ; il installe par-dessus.",
    "Installer: Er bricht nicht mehr mit einem Fehler ab, wenn Reste einer früheren Deinstallation übrig sind; er installiert darüber."],
  "Instalador: si algo falla, el botón «Copiar detalles» copia lo que pasó para que lo mandes a soporte. Tu nombre de usuario sale tapado.": [
    "Installer: if something fails, the “Copy details” button copies what happened so you can send it to support. Your user name is hidden.",
    "Instalador: se algo falhar, o botão «Copiar detalhes» copia o que aconteceu para você mandar ao suporte. Seu nome de usuário fica oculto.",
    "Installateur : en cas d’échec, le bouton « Copier les détails » copie ce qui s’est passé pour que vous l’envoyiez au support. Votre nom d’utilisateur est masqué.",
    "Installer: Wenn etwas schiefgeht, kopiert die Schaltfläche „Details kopieren“, was passiert ist, damit du es an den Support schicken kannst. Dein Benutzername wird verdeckt."],
  "El instalador ya no se llama «Puente»: ahora es «Instalador de Vigia» (Vigia-Setup.exe), también en Inicio y en Aplicaciones instaladas. Las instalaciones anteriores cambian solas al actualizar.": [
    "The installer is no longer called “Puente”: it’s now “Vigia Installer” (Vigia-Setup.exe), also in Start and Installed apps. Earlier installs switch on their own when they update.",
    "O instalador já não se chama «Puente»: agora é «Instalador do Vigia» (Vigia-Setup.exe), também no Iniciar e em Aplicativos instalados. As instalações anteriores mudam sozinhas ao atualizar.",
    "L’installateur ne s’appelle plus « Puente » : c’est maintenant « Installateur de Vigia » (Vigia-Setup.exe), aussi dans Démarrer et Applications installées. Les installations précédentes changent seules à la mise à jour.",
    "Der Installer heißt nicht mehr „Puente“: Er ist jetzt der „Vigia-Installer“ (Vigia-Setup.exe), auch im Start und unter Installierte Apps. Frühere Installationen wechseln beim Aktualisieren von selbst."],
  "Configuración: «Copiar reporte» copia un resumen para soporte (versión, equipo, sensores y avisos), con tu usuario y tu PC tapados. No se envía nada.": [
    "Settings: “Copy report” copies a summary for support (version, computer, sensors and warnings), with your user and PC name hidden. Nothing is sent.",
    "Configurações: «Copiar relatório» copia um resumo para o suporte (versão, computador, sensores e avisos), com seu usuário e seu PC ocultos. Nada é enviado.",
    "Paramètres : « Copier le rapport » copie un résumé pour le support (version, ordinateur, capteurs et avertissements), avec votre utilisateur et votre PC masqués. Rien n’est envoyé.",
    "Einstellungen: „Bericht kopieren“ kopiert eine Zusammenfassung für den Support (Version, Computer, Sensoren und Warnungen), mit verdecktem Benutzer- und PC-Namen. Es wird nichts gesendet."],
  "Monitor: con un juego abierto, el servicio de sensores lee solo el procesador y deja la RAM y los discos para después, para trabajar menos en segundo plano.": [
    "Monitor: with a game open, the sensor service reads only the processor and leaves RAM and drives for later, so it does less work in the background.",
    "Monitor: com um jogo aberto, o serviço de sensores lê só o processador e deixa a RAM e os discos para depois, para trabalhar menos em segundo plano.",
    "Moniteur : avec un jeu ouvert, le service des capteurs ne lit que le processeur et laisse la RAM et les disques pour plus tard, pour travailler moins en arrière-plan.",
    "Monitor: Bei offenem Spiel liest der Sensordienst nur den Prozessor und lässt RAM und Laufwerke für später, damit er im Hintergrund weniger arbeitet."],
  "BIOS: en las placas del catálogo, Memory Context Restore (solo con EXPO activo) y Power Down Enable se pueden cambiar, con aviso y sin recomendarlos.": [
    "BIOS: on catalog boards, Memory Context Restore (only with EXPO on) and Power Down Enable can be changed, with a warning and without recommending them.",
    "BIOS: nas placas do catálogo, Memory Context Restore (só com EXPO ativo) e Power Down Enable podem ser alterados, com aviso e sem recomendação.",
    "BIOS : sur les cartes du catalogue, Memory Context Restore (seulement avec EXPO activé) et Power Down Enable peuvent être modifiés, avec un avertissement et sans les recommander.",
    "BIOS: Auf Boards aus dem Katalog lassen sich Memory Context Restore (nur mit aktivem EXPO) und Power Down Enable ändern, mit Warnung und ohne Empfehlung."],
  "Sugerencias: tras medir los drivers, «Revisando otra vez…» se quita al llegar la revisión y el botón dice «Midiendo…».": [
    "Suggestions: after measuring drivers, “Checking again…” goes away when the check arrives and the button says “Measuring…”.",
    "Sugestões: depois de medir os drivers, «Verificando de novo…» some quando chega a verificação e o botão diz «Medindo…».",
    "Suggestions : après la mesure des pilotes, « Nouvelle vérification… » disparaît quand la vérification arrive et le bouton indique « Mesure… ».",
    "Vorschläge: Nach dem Messen der Treiber verschwindet „Prüfe erneut…“, sobald die Prüfung da ist, und die Schaltfläche zeigt „Wird gemessen…“."]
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
