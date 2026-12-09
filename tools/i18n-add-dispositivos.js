// Tarjetas de dispositivos y drivers agrupadas (0.21.12) en en/pt/fr/de. Uso: node tools/i18n-add-dispositivos.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
 "Están apagados en el Administrador de dispositivos (código 22). No es una avería: si los apagaste tú y no los usas, pueden quedarse así.": [
  "They're turned off in Device Manager (code 22). It's not a fault: if you turned them off and don't use them, they can stay that way.",
  "Estão desligados no Gerenciador de Dispositivos (código 22). Não é uma avaria: se você os desligou e não os usa, podem ficar assim.",
  "Ils sont désactivés dans le Gestionnaire de périphériques (code 22). Ce n’est pas une panne : si vous les avez désactivés et ne les utilisez pas, ils peuvent rester ainsi.",
  "Sie sind im Geräte-Manager deaktiviert (Code 22). Das ist kein Defekt: Wenn du sie deaktiviert hast und nicht nutzt, können sie so bleiben."
 ],
 "Hay {0} dispositivos deshabilitados": [
  "{0} devices are disabled",
  "Há {0} dispositivos desativados",
  "{0} périphériques sont désactivés",
  "{0} Geräte sind deaktiviert"
 ],
 "Hay un dispositivo deshabilitado": [
  "One device is disabled",
  "Há um dispositivo desativado",
  "Un périphérique est désactivé",
  "Ein Gerät ist deaktiviert"
 ],
 "Si alguno te hace falta, habilítalo en el Administrador de dispositivos. Vigia no los toca.": [
  "If you need one, enable it in Device Manager. Vigia doesn't touch them.",
  "Se precisar de algum, ative-o no Gerenciador de Dispositivos. O Vigia não mexe neles.",
  "Si vous en avez besoin, activez-le dans le Gestionnaire de périphériques. Vigia n’y touche pas.",
  "Wenn du eines brauchst, aktiviere es im Geräte-Manager. Vigia fasst sie nicht an."
 ],
 "Windows informa de {0} dispositivos con error": [
  "Windows reports {0} devices with an error",
  "O Windows informa {0} dispositivos com erro",
  "Windows signale {0} périphériques en erreur",
  "Windows meldet {0} Geräte mit Fehler"
 ],
 "Windows usa drivers estándar en {0} dispositivos": [
  "Windows uses standard drivers on {0} devices",
  "O Windows usa drivers padrão em {0} dispositivos",
  "Windows utilise des pilotes standard sur {0} périphériques",
  "Windows verwendet Standardtreiber für {0} Geräte"
 ],
 "y {0} más en el Administrador de dispositivos": [
  "and {0} more in Device Manager",
  "e mais {0} no Gerenciador de Dispositivos",
  "et {0} de plus dans le Gestionnaire de périphériques",
  "und {0} weitere im Geräte-Manager"
 ],
 "{0} · código {1}": [
  "{0} · code {1}",
  "{0} · código {1}",
  "{0} · code {1}",
  "{0} · Code {1}"
 ]
};
const S = JSON.parse(fs.readFileSync(path.join(dir, 'strings.json'), 'utf8').replace(/^\ufeff/, ''));
const keys = new Set(Array.isArray(S) ? S : Object.keys(S));
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const f = path.join(dir, `${lang}.json`);
  const raw = fs.readFileSync(f, 'utf8');
  const bom = raw.charCodeAt(0) === 0xfeff;
  const d = JSON.parse(bom ? raw.slice(1) : raw);
  let added = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (!keys.has(es)) { console.log(`no está en strings.json (se omite): ${es}`); continue; }
    if (d[es] !== tr[i]) { d[es] = tr[i]; added++; }
  }
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + JSON.stringify(d));
  console.log(`${lang}: +${added}`);
});
const SAME = ['Camera', 'Image'];
const sf = path.join(dir, 'same.json');
const same = JSON.parse(fs.readFileSync(sf, 'utf8').replace(/^\ufeff/, ''));
let sn = 0;
for (const x of SAME) if (!same.includes(x)) { same.push(x); sn++; }
fs.writeFileSync(sf, JSON.stringify(same, null, 1).replace(/\n/g, '\r\n') + '\r\n');
console.log(`same: +${sn}`);
