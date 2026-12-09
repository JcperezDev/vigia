// Restos de todo el equipo con Vigia como administrador (0.21.12) en en/pt/fr/de. Uso: node tools/i18n-add-restos-admin.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
 "solo claves de programas": ["program keys only", "só chaves de programas", "uniquement des clés de programmes", "nur Programmschlüssel"],
 "{0}: necesita administrador; no se tocó.": [
  "{0}: needs administrator; left untouched.",
  "{0}: precisa de administrador; não foi mexido.",
  "{0} : nécessite l’administrateur ; rien n’a été touché.",
  "{0}: braucht Administratorrechte; nicht angefasst."
 ],
 "abre Vigia como administrador para volver a ponerla.": [
  "open Vigia as administrator to put it back.",
  "abra o Vigia como administrador para recolocá-la.",
  "ouvrez Vigia en administrateur pour la remettre.",
  "öffne Vigia als Administrator, um ihn wiederherzustellen."
 ],
 "clave de todo el equipo: solo desde una copia sellada por Vigia": [
  "machine-wide key: only from a copy sealed by Vigia",
  "chave de todo o computador: só a partir de uma cópia selada pelo Vigia",
  "clé de tout l’ordinateur : uniquement depuis une copie scellée par Vigia",
  "computerweiter Schlüssel: nur aus einer von Vigia versiegelten Kopie"
 ],
 "clave no válida.": [
  "invalid key.",
  "chave inválida.",
  "clé non valide.",
  "ungültiger Schlüssel."
 ],
 "Las carpetas van a la Papelera de reciclaje (de ahí las recuperas). Las claves del registro se guardan antes en Copias de seguridad. Lo que es de todo el equipo (Archivos de programa, ProgramData y su registro) necesita administrador: con Vigia como administrador también se quita; si no, solo se enseña.": [
  "Folders go to the Recycle Bin (you can get them back from there). Registry keys are saved to Backups first. Machine-wide items (Program Files, ProgramData and their registry) need administrator: with Vigia running as administrator they're removed too; otherwise they're only shown.",
  "As pastas vão para a Lixeira (de lá você as recupera). As chaves do registro são salvas antes em Cópias de segurança. O que é de todo o computador (Arquivos de Programas, ProgramData e o registro dele) precisa de administrador: com o Vigia como administrador também é removido; se não, só é mostrado.",
  "Les dossiers vont dans la Corbeille (vous pouvez les y récupérer). Les clés du registre sont d’abord sauvegardées dans Sauvegardes. Ce qui concerne tout l’ordinateur (Program Files, ProgramData et leur registre) nécessite l’administrateur : avec Vigia en administrateur, c’est aussi supprimé ; sinon, c’est seulement affiché.",
  "Ordner kommen in den Papierkorb (dort holst du sie zurück). Registry-Schlüssel werden vorher in Backups gesichert. Computerweites (Programme, ProgramData und deren Registry) braucht Administratorrechte: Mit Vigia als Administrator wird es auch entfernt, sonst nur angezeigt."
 ],
 "Restos al desinstalar: con Vigia como administrador también se quitan las carpetas de Archivos de programa y ProgramData (a la Papelera) y sus claves del registro del equipo, con copia antes. Siempre ves la lista y eliges qué se quita.": [
  "Leftovers after uninstalling: with Vigia running as administrator, folders in Program Files and ProgramData (to the Recycle Bin) and their machine-wide registry keys are removed too, backed up first. You always see the list and choose what goes.",
  "Restos ao desinstalar: com o Vigia como administrador, também são removidas as pastas de Arquivos de Programas e ProgramData (para a Lixeira) e as chaves do registro do computador, com cópia antes. Você sempre vê a lista e escolhe o que sai.",
  "Restes après désinstallation : avec Vigia en administrateur, les dossiers de Program Files et ProgramData (vers la Corbeille) et leurs clés de registre de l’ordinateur sont aussi supprimés, sauvegardés avant. Vous voyez toujours la liste et choisissez ce qui part.",
  "Reste nach dem Deinstallieren: Mit Vigia als Administrator werden auch Ordner in Programme und ProgramData (in den Papierkorb) und ihre computerweiten Registry-Schlüssel entfernt, vorher gesichert. Du siehst immer die Liste und wählst, was weg soll."
 ]
};
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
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
});
const SAME = ['Uninstall'];
const sf = path.join(dir, 'same.json');
const sraw = fs.readFileSync(sf, 'utf8');
const same = JSON.parse(sraw.charCodeAt(0) === 0xfeff ? sraw.slice(1) : sraw);
let sn = 0;
for (const x of SAME) if (!same.includes(x)) { same.push(x); sn++; }
fs.writeFileSync(sf, JSON.stringify(same, null, 1).replace(/\n/g, '\r\n') + '\r\n');
console.log(`same: +${sn}`);
