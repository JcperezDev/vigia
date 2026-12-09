// Restos al desinstalar (0.21.9): textos de «Lo que dejó» y «Quitar a la fuerza» en en/pt/fr/de. Uso: node tools/i18n-add-restos.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  "— {0}. Revisa la lista: solo se quita lo marcado.": ["— {0}. Check the list: only what's ticked gets removed.", "— {0}. Revise a lista: só o que estiver marcado é removido.", "— {0}. Vérifiez la liste : seul ce qui est coché est supprimé.", "— {0}. Prüfe die Liste: Nur Markiertes wird entfernt."],
  "— no dejó nada en los sitios donde mira Vigia.": ["— left nothing behind in the places Vigia checks.", "— não deixou nada nos lugares onde o Vigia procura.", "— n’a rien laissé aux endroits que Vigia vérifie.", "— hat an den Orten, die Vigia prüft, nichts hinterlassen."],
  "({0} liberados)": ["({0} freed)", "({0} liberados)", "({0} libérés)", "({0} freigegeben)"],
  "{0} a la Papelera": ["{0} to the Recycle Bin", "{0} para a Lixeira", "{0} vers la Corbeille", "{0} in den Papierkorb"],
  "{0} del registro (con copia antes)": ["{0} from the registry (backed up first)", "{0} do registro (com cópia antes)", "{0} du registre (sauvegardée avant)", "{0} aus der Registry (vorher gesichert)"],
  "{0} vuelve a estar instalado: no se quitó nada.": ["{0} is installed again: nothing was removed.", "{0} está instalado de novo: nada foi removido.", "{0} est de nouveau installé : rien n’a été supprimé.", "{0} ist wieder installiert: nichts wurde entfernt."],
  "{0}: no se pudo copiar antes de borrar; no se tocó.": ["{0}: couldn't back it up before deleting; left untouched.", "{0}: não foi possível copiar antes de apagar; não foi mexido.", "{0} : impossible de sauvegarder avant suppression ; rien n’a été touché.", "{0}: konnte vor dem Löschen nicht gesichert werden; nicht angefasst."],
  "{0}: no se tocó ({1}).": ["{0}: left untouched ({1}).", "{0}: não foi mexido ({1}).", "{0} : non touché ({1}).", "{0}: nicht angefasst ({1})."],
  "{0}. Lo que no marcaste no se toca.": ["{0}. Anything you didn't tick stays as is.", "{0}. O que você não marcou não é mexido.", "{0}. Ce que vous n’avez pas coché n’est pas touché.", "{0}. Was du nicht markiert hast, bleibt unangetastet."],
  "abierto: {0}": ["open: {0}", "aberto: {0}", "ouvert : {0}", "geöffnet: {0}"],
  "Buscando lo que dejó…": ["Looking for what it left behind…", "Procurando o que ficou para trás…", "Recherche de ce qu’il a laissé…", "Suche nach Resten…"],
  "Buscar restos": ["Look for leftovers", "Procurar restos", "Chercher les restes", "Reste suchen"],
  "Carpeta": ["Folder", "Pasta", "Dossier", "Ordner"],
  "carpeta de Windows": ["Windows folder", "pasta do Windows", "dossier de Windows", "Windows-Ordner"],
  "carpeta del sistema": ["system folder", "pasta do sistema", "dossier système", "Systemordner"],
  "carpeta personal": ["personal folder", "pasta pessoal", "dossier personnel", "persönlicher Ordner"],
  "clave de Windows: no se restaura": ["Windows key: not restored", "chave do Windows: não é restaurada", "clé de Windows : non restaurée", "Windows-Schlüssel: wird nicht wiederhergestellt"],
  "clave no válida": ["invalid key", "chave inválida", "clé non valide", "ungültiger Schlüssel"],
  "cosa encontrada": ["thing found", "coisa encontrada", "élément trouvé", "Fund"],
  "cosas encontradas": ["things found", "coisas encontradas", "éléments trouvés", "Funde"],
  "Dejarlo así": ["Leave it", "Deixar assim", "Laisser tel quel", "So lassen"],
  "demasiado arriba": ["too high up", "alto demais", "trop haut", "zu weit oben"],
  "demasiado grande": ["too big", "grande demais", "trop grand", "zu groß"],
  "Entrada en «Desinstalar programas»": ["Entry in “Uninstall programs”", "Entrada em “Desinstalar programas”", "Entrée dans « Désinstaller des programmes »", "Eintrag in „Programme deinstallieren“"],
  "Es del registro de todo el equipo: necesita administrador. Vigia no lo borra.": ["It's in the whole-PC registry: needs administrator. Vigia doesn't delete it.", "É do registro de todo o computador: precisa de administrador. O Vigia não apaga.", "C’est dans le registre de tout le PC : il faut être administrateur. Vigia ne le supprime pas.", "Es gehört zur Registry des ganzen PCs: braucht Administrator. Vigia löscht es nicht."],
  "Ese programa tiene su desinstalador: usa «Desinstalar».": ["That program has its uninstaller: use “Uninstall”.", "Esse programa tem desinstalador: use “Desinstalar”.", "Ce programme a son désinstalleur : utilisez « Désinstaller ».", "Dieses Programm hat seinen Deinstaller: nutze „Deinstallieren“."],
  "Esta búsqueda ya caducó: vuelve a buscar los restos.": ["This search has expired: look for leftovers again.", "Esta busca expirou: procure os restos de novo.", "Cette recherche a expiré : relancez la recherche des restes.", "Diese Suche ist abgelaufen: suche die Reste erneut."],
  "Está en una carpeta de todo el equipo: necesita administrador. Ábrela y bórrala tú si quieres.": ["It's in a whole-PC folder: needs administrator. Open it and delete it yourself if you want.", "Está numa pasta de todo o computador: precisa de administrador. Abra e apague você mesmo se quiser.", "C’est dans un dossier de tout le PC : il faut être administrateur. Ouvrez-le et supprimez-le vous-même si vous voulez.", "Liegt in einem Ordner des ganzen PCs: braucht Administrator. Öffne ihn und lösche ihn selbst, wenn du willst."],
  "Instalado el {0}": ["Installed on {0}", "Instalado em {0}", "Installé le {0}", "Installiert am {0}"],
  "Las carpetas están en la Papelera de reciclaje.": ["The folders are in the Recycle Bin.", "As pastas estão na Lixeira.", "Les dossiers sont dans la Corbeille.", "Die Ordner sind im Papierkorb."],
  "Las carpetas van a la Papelera de reciclaje (de ahí las recuperas). Las claves del registro se guardan antes en Copias de seguridad. Lo que es de todo el equipo solo se enseña: necesita administrador.": ["Folders go to the Recycle Bin (you can get them back from there). Registry keys are saved first in Backups. Whole-PC items are only shown: they need administrator.", "As pastas vão para a Lixeira (dá para recuperar de lá). As chaves do registro são salvas antes em Cópias de segurança. O que é de todo o computador só é mostrado: precisa de administrador.", "Les dossiers vont dans la Corbeille (vous pouvez les récupérer de là). Les clés du registre sont d’abord sauvegardées dans Sauvegardes. Ce qui concerne tout le PC est seulement affiché : il faut être administrateur.", "Ordner kommen in den Papierkorb (dort kannst du sie zurückholen). Registry-Schlüssel werden vorher in Sicherungen gespeichert. Was den ganzen PC betrifft, wird nur angezeigt: braucht Administrator."],
  "Lo cancelaste.": ["You cancelled it.", "Você cancelou.", "Vous l’avez annulé.", "Du hast abgebrochen."],
  "Lo que dejó": ["What it left behind", "O que ficou para trás", "Ce qu’il a laissé", "Was zurückblieb"],
  "lo usa {0}": ["used by {0}", "usado por {0}", "utilisé par {0}", "wird von {0} genutzt"],
  "no se pudo crear la clave.": ["couldn't create the key.", "não foi possível criar a chave.", "impossible de créer la clé.", "Schlüssel konnte nicht erstellt werden."],
  "No se pudo guardar la copia del registro: no se borró ninguna clave.": ["Couldn't save the registry backup: no key was deleted.", "Não foi possível salvar a cópia do registro: nenhuma chave foi apagada.", "Impossible d’enregistrer la sauvegarde du registre : aucune clé n’a été supprimée.", "Registry-Sicherung konnte nicht gespeichert werden: kein Schlüssel wurde gelöscht."],
  "no se puede leer": ["can't be read", "não dá para ler", "illisible", "nicht lesbar"],
  "No se quitó nada.": ["Nothing was removed.", "Nada foi removido.", "Rien n’a été supprimé.", "Nichts wurde entfernt."],
  "Quitado: {0}{1}.": ["Removed: {0}{1}.", "Removido: {0}{1}.", "Supprimé : {0}{1}.", "Entfernt: {0}{1}."],
  "Quitar {0} a la fuerza": ["Force-remove {0}", "Remover {0} à força", "Forcer la suppression de {0}", "{0} erzwungen entfernen"],
  "Quitar a la fuerza": ["Force remove", "Remover à força", "Forcer la suppression", "Erzwungen entfernen"],
  "Quitar lo marcado": ["Remove ticked items", "Remover o marcado", "Supprimer la sélection", "Markiertes entfernen"],
  "Quitar lo marcado ({0})": ["Remove ticked items ({0})", "Remover o marcado ({0})", "Supprimer la sélection ({0})", "Markiertes entfernen ({0})"],
  "Quitar los restos de {0}": ["Remove {0}'s leftovers", "Remover os restos de {0}", "Supprimer les restes de {0}", "Reste von {0} entfernen"],
  "Registro": ["Registry", "Registro", "Registre", "Registry"],
  "Registro de antes puesto. Las carpetas se recuperan desde la Papelera.": ["Previous registry put back. Folders can be recovered from the Recycle Bin.", "Registro de antes restaurado. As pastas se recuperam pela Lixeira.", "Registre d’avant remis. Les dossiers se récupèrent depuis la Corbeille.", "Vorherige Registry wiederhergestellt. Ordner holst du aus dem Papierkorb zurück."],
  "Registro: {0}": ["Registry: {0}", "Registro: {0}", "Registre : {0}", "Registry: {0}"],
  "Restos de {0}": ["Leftovers of {0}", "Restos de {0}", "Restes de {0}", "Reste von {0}"],
  "Sigue ahí: puede que algo dentro esté en uso.": ["It's still there: something inside may be in use.", "Continua lá: pode ser que algo dentro esteja em uso.", "C’est toujours là : quelque chose à l’intérieur est peut-être utilisé.", "Noch da: Etwas darin wird vielleicht verwendet."],
  "solo claves de programas de tu usuario": ["only program keys of your user", "só chaves de programas do seu usuário", "uniquement les clés de programmes de votre utilisateur", "nur Programmschlüssel deines Benutzers"],
  "Su desinstalador ya no está. Vigia puede buscar lo que dejó y quitar su entrada de la lista.": ["Its uninstaller is gone. Vigia can look for what it left behind and remove its entry from the list.", "O desinstalador dele sumiu. O Vigia pode procurar o que ficou e remover a entrada da lista.", "Son désinstalleur a disparu. Vigia peut chercher ce qu’il a laissé et retirer son entrée de la liste.", "Sein Deinstaller fehlt. Vigia kann die Reste suchen und den Eintrag aus der Liste entfernen."],
  "vacía": ["empty", "vazia", "vide", "leer"],
  "valor o subclave": ["value or subkey", "valor ou subchave", "valeur ou sous-clé", "Wert oder Unterschlüssel"],
  "valores o subclaves": ["values or subkeys", "valores ou subchaves", "valeurs ou sous-clés", "Werte oder Unterschlüssel"],
  "Vigia busca sus carpetas y su registro y te los enseña. No se quita nada hasta que lo marques y confirmes.": ["Vigia looks for its folders and registry and shows them to you. Nothing is removed until you tick it and confirm.", "O Vigia procura as pastas e o registro dele e mostra para você. Nada é removido até você marcar e confirmar.", "Vigia cherche ses dossiers et son registre et vous les montre. Rien n’est supprimé tant que vous ne cochez pas et ne confirmez pas.", "Vigia sucht seine Ordner und Registry-Einträge und zeigt sie dir. Nichts wird entfernt, bis du es markierst und bestätigst."],
  "Volver a poner el registro": ["Put the registry back", "Restaurar o registro", "Remettre le registre", "Registry zurücksetzen"],
  "Vuelven las claves del registro del programa. Las carpetas no: esas se recuperan desde la Papelera de reciclaje.": ["The program's registry keys come back. Folders don't: get those back from the Recycle Bin.", "As chaves do registro do programa voltam. As pastas não: essas se recuperam pela Lixeira.", "Les clés du registre du programme reviennent. Pas les dossiers : ceux-là se récupèrent depuis la Corbeille.", "Die Registry-Schlüssel des Programms kommen zurück. Ordner nicht: die holst du aus dem Papierkorb."],
  "Windows no la pudo mover a la Papelera (código {0}). ¿Hay algo abierto dentro?": ["Windows couldn't move it to the Recycle Bin (code {0}). Is something open inside?", "O Windows não conseguiu mover para a Lixeira (código {0}). Tem algo aberto dentro?", "Windows n’a pas pu la déplacer vers la Corbeille (code {0}). Quelque chose est-il ouvert dedans ?", "Windows konnte ihn nicht in den Papierkorb verschieben (Code {0}). Ist darin etwas geöffnet?"],
};
// nombres de carpetas y claves que solo se comparan, nunca se ven traducidos
const SAME = ["Binary", "Cache", "Classes", "Clients", "common files", "internet explorer", "Policies", "program files", "program files (x86)", "Software", "start menu", "String", "system volume information", "windows defender", "windows nt"];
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
const sf = path.join(dir, 'same.json');
const sraw = fs.readFileSync(sf, 'utf8');
const same = JSON.parse(sraw.charCodeAt(0) === 0xfeff ? sraw.slice(1) : sraw);
let sn = 0;
for (const s of SAME) if (!same.includes(s)) { same.push(s); sn++; }
fs.writeFileSync(sf, JSON.stringify(same, null, 1).replace(/\n/g, '\r\n') + '\r\n');
console.log(`same: +${sn}`);
