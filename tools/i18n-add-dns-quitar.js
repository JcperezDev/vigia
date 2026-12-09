'use strict';
// Red: «Quitar DNS» en todas las conexiones (IPv4 e IPv6). node.exe tools/i18n-add-dns-quitar.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Quitar DNS": ["Remove DNS", "Remover DNS", "Retirer les DNS", "DNS entfernen"],
  "Quita los DNS puestos a mano y vuelven los de tu router, como viene Windows.": [
    "Removes the DNS servers set by hand and your router's come back, the way Windows ships.",
    "Remove os DNS colocados à mão e voltam os do seu roteador, como vem o Windows.",
    "Retire les DNS mis à la main ; ceux de votre box reviennent, comme Windows est livré.",
    "Entfernt die von Hand gesetzten DNS-Server; die deines Routers kommen zurück, wie Windows ausgeliefert wird."],
  "Vuelven los DNS de tu router en:": [
    "Your router's DNS comes back on:", "Voltam os DNS do seu roteador em:", "Les DNS de votre box reviennent sur :", "Die DNS-Server deines Routers kommen zurück auf:"],
  "Vigia guarda antes los de ahora; los recuperas con «Volver al DNS de antes».": [
    "Vigia saves the current ones first; you get them back with “Back to the previous DNS”.",
    "O Vigia guarda antes os de agora; você os recupera com «Voltar ao DNS anterior».",
    "Vigia enregistre d’abord ceux d’aujourd’hui ; vous les récupérez avec « Revenir au DNS d'avant ».",
    "Vigia speichert vorher die aktuellen; du bekommst sie mit „Zurück zum vorherigen DNS“ wieder."],
  "Conexión que no está conectada ahora": ["Connection that isn't connected right now", "Conexão que não está conectada agora", "Connexion non connectée en ce moment", "Verbindung, die gerade nicht verbunden ist"],
  "No hay DNS puestos a mano: ya está como viene Windows.": [
    "No DNS set by hand: it's already the way Windows ships.", "Não há DNS colocados à mão: já está como vem o Windows.",
    "Aucun DNS mis à la main : c’est déjà comme Windows est livré.", "Keine von Hand gesetzten DNS-Server: Es ist schon so, wie Windows ausgeliefert wird."],
  "No hay DNS que quitar: los que tienes son de tu propia red y Vigia no los toca.": [
    "No DNS to remove: the ones you have belong to your own network and Vigia doesn't touch them.",
    "Não há DNS para remover: os que você tem são da sua própria rede e o Vigia não mexe neles.",
    "Aucun DNS à retirer : ceux que vous avez sont ceux de votre propre réseau et Vigia n’y touche pas.",
    "Keine DNS-Server zu entfernen: Deine gehören zu deinem eigenen Netz, Vigia fasst sie nicht an."],
  "Listo: se quitó el DNS puesto a mano y vuelve a darlo tu router.": [
    "Done: the DNS set by hand was removed and your router provides it again.", "Pronto: o DNS colocado à mão foi removido e o seu roteador volta a fornecê-lo.",
    "C’est fait : le DNS mis à la main a été retiré et votre box le fournit de nouveau.", "Fertig: Der von Hand gesetzte DNS wurde entfernt, dein Router liefert ihn wieder."],
  "Listo: se quitaron los DNS puestos a mano en {0} sitios y vuelve a darlos tu router.": [
    "Done: DNS set by hand was removed in {0} places and your router provides it again.", "Pronto: os DNS colocados à mão foram removidos em {0} lugares e o seu roteador volta a fornecê-los.",
    "C’est fait : les DNS mis à la main ont été retirés à {0} endroits et votre box les fournit de nouveau.", "Fertig: Von Hand gesetzte DNS-Server wurden an {0} Stellen entfernt, dein Router liefert sie wieder."],
  "Windows no dejó quitar el DNS de {0} ({1}).": [
    "Windows didn't allow removing the DNS of {0} ({1}).", "O Windows não deixou remover o DNS de {0} ({1}).", "Windows n’a pas permis de retirer le DNS de {0} ({1}).", "Windows hat das Entfernen des DNS von {0} nicht erlaubt ({1})."],
  "Windows no dejó quitar el DNS de {0}.": [
    "Windows didn't allow removing the DNS of {0}.", "O Windows não deixou remover o DNS de {0}.", "Windows n’a pas permis de retirer le DNS de {0}.", "Windows hat das Entfernen des DNS von {0} nicht erlaubt."],
  "Windows no dejó volver a poner el DNS de {0} ({1}).": [
    "Windows didn't allow putting back the DNS of {0} ({1}).", "O Windows não deixou voltar a colocar o DNS de {0} ({1}).", "Windows n’a pas permis de remettre le DNS de {0} ({1}).", "Windows hat das Zurücksetzen des DNS von {0} nicht erlaubt ({1})."],
  "La copia del DNS de antes está dañada; no se cambió nada.": [
    "The copy of the previous DNS is damaged; nothing was changed.", "A cópia do DNS anterior está danificada; nada foi alterado.", "La copie du DNS d’avant est endommagée ; rien n’a été modifié.", "Die Kopie des vorherigen DNS ist beschädigt; nichts wurde geändert."],
  "conexión no válida": ["invalid connection", "conexão inválida", "connexion non valide", "ungültige Verbindung"],
  "código {0}: {1}": ["code {0}: {1}", "código {0}: {1}", "code {0} : {1}", "Code {0}: {1}"],
};
const strings = new Set(JSON.parse(fs.readFileSync(path.join(dir, 'strings.json'), 'utf8').replace(/^\ufeff/, '')));
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    if (!strings.has(es)) { console.log('no está en strings.json:', es); continue; }
    if (data[es] && data[es] !== es) continue;
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data)); console.log(lang, n);
});
