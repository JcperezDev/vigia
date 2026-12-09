'use strict';
// USB de Windows 11: «sin TPM» y «cuenta local». Orden: inglés, portugués, francés, alemán.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Solo Windows 11. Para PCs viejos. Microsoft no da soporte a esos equipos.": ["Windows 11 only. For older PCs. Microsoft doesn't support those PCs.", "Só Windows 11. Para PCs antigos. A Microsoft não dá suporte a esses equipamentos.", "Windows 11 uniquement. Pour les vieux PC. Microsoft ne prend pas en charge ces PC.", "Nur Windows 11. Für alte PCs. Microsoft unterstützt diese PCs nicht."],
  "Al instalar no pide cuenta de Microsoft: Windows te pide nombre y contraseña.": ["Setup doesn't ask for a Microsoft account: Windows asks you for a name and password.", "Na instalação não pede conta Microsoft: o Windows pede nome e senha.", "L’installation ne demande pas de compte Microsoft : Windows vous demande un nom et un mot de passe.", "Bei der Installation wird kein Microsoft-Konto verlangt: Windows fragt dich nach Name und Passwort."],
};
const known = new Set(JSON.parse(fs.readFileSync(path.join(dir, 'strings.json'), 'utf8').replace(/^\ufeff/, '')));
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    if (!known.has(es)) { console.log('no está en strings.json:', es); continue; }
    if (data[es]) continue;
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data)); console.log(lang, n);
});
