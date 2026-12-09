// «Actualizar» sin escribir en Archivos de programa (en/pt/fr/de). Uso: node tools/i18n-add-puente.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
 "El Puente publicado ({0}) es más viejo que el que tienes ({1}); no lo abrí.": [
  "The published Puente ({0}) is older than the one you have ({1}); I didn't open it.",
  "O Puente publicado ({0}) é mais antigo que o que você tem ({1}); não o abri.",
  "Le Puente publié ({0}) est plus ancien que celui que tu as ({1}) ; je ne l'ai pas ouvert.",
  "Der veröffentlichte Puente ({0}) ist älter als deiner ({1}); ich habe ihn nicht geöffnet."
 ],
 "Para eso hacen falta permisos de administrador: lo hace Puente.": [
  "That needs administrator rights: Puente does it.",
  "Isso precisa de permissões de administrador: o Puente faz isso.",
  "Il faut des droits d'administrateur pour ça : c'est Puente qui s'en charge.",
  "Dafür braucht es Administratorrechte: das erledigt Puente."
 ],
 "«Actualizar» ya no escribe nunca en Archivos de programa: baja Puente firmado a una carpeta temporal y es él quien pide permiso y deja la carpeta de Vigia protegida. Se acabó el «acceso denegado» al salir una versión nueva.": [
  "\"Update\" never writes to Program Files anymore: it downloads the signed Puente to a temporary folder, and Puente asks for permission and leaves Vigia's folder protected. No more \"access denied\" when a new version comes out.",
  "\"Atualizar\" nunca mais escreve em Arquivos de Programas: baixa o Puente assinado para uma pasta temporária, e é ele quem pede permissão e deixa a pasta do Vigia protegida. Acabou o \"acesso negado\" quando sai uma versão nova.",
  "« Mettre à jour » n'écrit plus jamais dans Program Files : il télécharge Puente signé dans un dossier temporaire, et c'est lui qui demande l'autorisation et laisse le dossier de Vigia protégé. Fini le « accès refusé » à chaque nouvelle version.",
  "„Aktualisieren“ schreibt nie mehr in Programme: Es lädt den signierten Puente in einen temporären Ordner, und der fragt nach der Berechtigung und lässt Vigias Ordner geschützt. Schluss mit „Zugriff verweigert“, wenn eine neue Version erscheint."
 ]
};

const SAME = [];
const langs = ['en', 'pt', 'fr', 'de'];
for (const [i, lang] of langs.entries()) {
  const f = path.join(dir, `${lang}.json`);
  const raw = fs.readFileSync(f, 'utf8');
  const bom = raw.charCodeAt(0) === 0xfeff;
  const d = JSON.parse(bom ? raw.slice(1) : raw);
  let added = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw new Error(`faltan idiomas: ${es}`);
    if (!(es in d)) { d[es] = tr[i]; added++; }
  }
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + JSON.stringify(d));
  console.log(`${lang}: +${added}`);
}
// textos iguales en todos los idiomas (nombres y patrones)
{
  const f = path.join(dir, 'same.json');
  const raw = fs.readFileSync(f, 'utf8');
  const bom = raw.charCodeAt(0) === 0xfeff;
  const crlf = raw.includes('\r\n');
  const d = JSON.parse(bom ? raw.slice(1) : raw);
  const add = SAME.filter((s) => !d.includes(s));
  d.push(...add);
  let out = JSON.stringify(d, null, 1);
  if (crlf) out = out.replace(/\n/g, '\r\n');
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + out + (raw.endsWith('\n') ? (crlf ? '\r\n' : '\n') : ''));
  console.log(`same: +${add.length}`);
}
