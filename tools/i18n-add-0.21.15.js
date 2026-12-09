'use strict';
// Novedades 0.21.15 (quitar sin restos, BitLocker sin admin, guía BIOS AMD, limpieza). node.exe tools/i18n-add-0.21.15.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Quitar Vigia sin restos y BIOS más clara": [
    "Remove Vigia without leftovers and a clearer BIOS screen",
    "Remover o Vigia sem restos e BIOS mais clara",
    "Désinstaller Vigia sans restes et un BIOS plus clair",
    "Vigia ohne Reste entfernen und ein klareres BIOS"],
  "Quitar Vigia: la carpeta de Archivos de programa se borra al momento, sin esperar a reiniciar. Si una versión anterior dejó esa carpeta a medias, el instalador ya no se para con «Ya hay una carpeta…»: la reconoce y sigue.": [
    "Removing Vigia: the Program Files folder is deleted right away, without waiting for a restart. If an earlier version left that folder half removed, the installer no longer stops at “There is already a folder…”: it recognizes it and carries on.",
    "Remover o Vigia: a pasta de Arquivos de Programas é apagada na hora, sem esperar reiniciar. Se uma versão anterior deixou essa pasta pela metade, o instalador já não para em «Já existe uma pasta…»: ele a reconhece e continua.",
    "Désinstaller Vigia : le dossier de Program Files est supprimé tout de suite, sans attendre un redémarrage. Si une version précédente a laissé ce dossier à moitié supprimé, l’installateur ne s’arrête plus sur « Il y a déjà un dossier… » : il le reconnaît et continue.",
    "Vigia entfernen: Der Ordner unter „Programme“ wird sofort gelöscht, ohne auf einen Neustart zu warten. Hat eine frühere Version diesen Ordner halb entfernt zurückgelassen, bleibt der Installer nicht mehr bei „Es gibt bereits einen Ordner…“ stehen: Er erkennt ihn und macht weiter."],
  "BIOS y Diagnóstico: el estado de BitLocker se lee también cuando Windows no deja preguntarlo de la forma normal. Antes salía «No se pudo comprobar BitLocker en C:» aunque estuviera apagado.": [
    "BIOS and Diagnostics: the BitLocker status is also read when Windows doesn’t allow asking for it the usual way. Before, “Could not check BitLocker on C:” appeared even when it was off.",
    "BIOS e Diagnóstico: o estado do BitLocker também é lido quando o Windows não deixa perguntar da forma normal. Antes aparecia «Não foi possível verificar o BitLocker em C:» mesmo desligado.",
    "BIOS et Diagnostic : l’état de BitLocker est aussi lu quand Windows ne permet pas de le demander de la façon habituelle. Avant, « Impossible de vérifier BitLocker sur C: » s’affichait même s’il était désactivé.",
    "BIOS und Diagnose: Der BitLocker-Status wird auch gelesen, wenn Windows die übliche Abfrage nicht erlaubt. Vorher erschien „BitLocker auf C: konnte nicht geprüft werden“, auch wenn es aus war."],
  "BIOS: con una placa fuera del catálogo y procesador AMD, Vigia te dice dónde se cambian Re-Size BAR, Above 4G y el perfil de la RAM. Antes la lista salía vacía.": [
    "BIOS: with a board outside the catalog and an AMD processor, Vigia tells you where Re-Size BAR, Above 4G and the RAM profile are changed. Before, the list came out empty.",
    "BIOS: com uma placa fora do catálogo e processador AMD, o Vigia diz onde se alteram Re-Size BAR, Above 4G e o perfil da RAM. Antes a lista saía vazia.",
    "BIOS : avec une carte hors catalogue et un processeur AMD, Vigia vous indique où se modifient Re-Size BAR, Above 4G et le profil de la RAM. Avant, la liste était vide.",
    "BIOS: Bei einem Mainboard außerhalb des Katalogs und einem AMD-Prozessor sagt dir Vigia, wo Re-Size BAR, Above 4G und das RAM-Profil geändert werden. Vorher war die Liste leer."],
  "Limpieza: ya no ofrece «Componentes viejos de Windows Update»; Windows los limpia solo y así puedes seguir desinstalando actualizaciones. Al limpiar, la animación sigue hasta que termina la medición nueva.": [
    "Cleanup: it no longer offers “Old Windows Update components”; Windows cleans them up by itself, and this way you can keep uninstalling updates. While cleaning, the animation stays until the new measurement finishes.",
    "Limpeza: já não oferece «Componentes antigos do Windows Update»; o Windows os limpa sozinho e assim você pode continuar desinstalando atualizações. Ao limpar, a animação continua até terminar a nova medição.",
    "Nettoyage : il ne propose plus « Anciens composants de Windows Update » ; Windows les nettoie tout seul, et vous pouvez ainsi continuer à désinstaller des mises à jour. Pendant le nettoyage, l’animation reste jusqu’à la fin de la nouvelle mesure.",
    "Bereinigung: „Alte Windows-Update-Komponenten“ werden nicht mehr angeboten; Windows räumt sie selbst auf, und so kannst du Updates weiter deinstallieren. Beim Bereinigen bleibt die Animation, bis die neue Messung fertig ist."]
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
