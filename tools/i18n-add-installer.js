// «Puente» pasa a llamarse «Instalador de Vigia» (Vigia-Setup.exe) en los mensajes de Vigia (en/pt/fr/de).
// Uso: node tools/i18n-add-instalador.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
 "El instalador publicado ({0}) es más viejo que el que tienes ({1}); no lo abrí.": [
  "The published installer ({0}) is older than the one you have ({1}); I didn't open it.",
  "O instalador publicado ({0}) é mais antigo que o que você tem ({1}); não o abri.",
  "L'installateur publié ({0}) est plus ancien que celui que tu as ({1}) ; je ne l'ai pas ouvert.",
  "Der veröffentlichte Installer ({0}) ist älter als deiner ({1}); ich habe ihn nicht geöffnet."
 ],
 "El instalador publicado ({0}) es más viejo que el que tienes ({1}); no lo cambié.": [
  "The published installer ({0}) is older than the one you have ({1}); I didn't replace it.",
  "O instalador publicado ({0}) é mais antigo que o que você tem ({1}); não o troquei.",
  "L'installateur publié ({0}) est plus ancien que celui que tu as ({1}) ; je ne l'ai pas remplacé.",
  "Der veröffentlichte Installer ({0}) ist älter als deiner ({1}); ich habe ihn nicht ersetzt."
 ],
 "Falta el instalador en la carpeta de Vigia. Descarga Vigia-Setup.exe de la página de Vigia y ábrelo.": [
  "The installer is missing from Vigia's folder. Download Vigia-Setup.exe from Vigia's page and open it.",
  "Falta o instalador na pasta do Vigia. Baixe o Vigia-Setup.exe da página do Vigia e abra-o.",
  "L'installateur manque dans le dossier de Vigia. Télécharge Vigia-Setup.exe depuis la page de Vigia et ouvre-le.",
  "Im Vigia-Ordner fehlt der Installer. Lade Vigia-Setup.exe von der Vigia-Seite herunter und öffne es."
 ],
 "Para eso hacen falta permisos de administrador: lo hace el instalador de Vigia.": [
  "That needs administrator rights: the Vigia Installer does it.",
  "Isso precisa de permissões de administrador: o Instalador do Vigia faz isso.",
  "Il faut des droits d'administrateur pour ça : c'est l'Installateur de Vigia qui s'en charge.",
  "Dafür braucht es Administratorrechte: das erledigt der Vigia-Installer."
 ],
 "La firma del instalador no coincide: no lo instalé.": [
  "The installer's signature doesn't match: I didn't install it.",
  "A assinatura do instalador não confere: não o instalei.",
  "La signature de l'installateur ne correspond pas : je ne l'ai pas installé.",
  "Die Signatur des Installers stimmt nicht: Ich habe ihn nicht installiert."
 ],
 "El instalador cambió en disco antes de usarlo: no lo instalé.": [
  "The installer changed on disk before it was used: I didn't install it.",
  "O instalador mudou no disco antes de ser usado: não o instalei.",
  "L'installateur a changé sur le disque avant d'être utilisé : je ne l'ai pas installé.",
  "Der Installer hat sich auf der Festplatte geändert, bevor er benutzt wurde: Ich habe ihn nicht installiert."
 ],
 "No pude bajar el instalador: {0}": [
  "Couldn't download the installer: {0}",
  "Não consegui baixar o instalador: {0}",
  "Je n'ai pas pu télécharger l'installateur : {0}",
  "Konnte den Installer nicht herunterladen: {0}"
 ],
 "Vigia no está en una carpeta protegida, así que no pide permisos de administrador desde ahí. Instálala con Vigia-Setup.exe (Archivos de programa) y vuelve a intentarlo.": [
  "Vigia isn't in a protected folder, so it won't ask for administrator permission from there. Install it with Vigia-Setup.exe (Program Files) and try again.",
  "O Vigia não está numa pasta protegida, então não pede permissão de administrador a partir daí. Instale-o com o Vigia-Setup.exe (Arquivos de Programas) e tente de novo.",
  "Vigia n'est pas dans un dossier protégé, il ne demande donc pas l'autorisation d'administrateur depuis là. Installe-le avec Vigia-Setup.exe (Program Files) et réessaie.",
  "Vigia liegt nicht in einem geschützten Ordner und fragt von dort keine Administratorrechte an. Installiere es mit Vigia-Setup.exe (Programme) und versuche es erneut."
 ],
 "No pude abrir el instalador de Vigia.": [
  "Couldn't open the Vigia Installer.",
  "Não consegui abrir o Instalador do Vigia.",
  "Je n'ai pas pu ouvrir l'Installateur de Vigia.",
  "Konnte den Vigia-Installer nicht öffnen."
 ]
};

const strings = new Set(JSON.parse(fs.readFileSync(path.join(dir, 'strings.json'), 'utf8').replace(/^\ufeff/, '')));
for (const k of Object.keys(T)) if (!strings.has(k)) { console.warn('no está en strings.json (¿falta i18n-extract?): ' + k); delete T[k]; }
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
