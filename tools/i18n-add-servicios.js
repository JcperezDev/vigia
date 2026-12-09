// Diagnóstico: solo los servicios que importan (en/pt/fr/de). Uso: node tools/i18n-add-servicios.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
 "{0} en los últimos {1} días de servicios que no arrancaron o se cerraron solos. Si el PC va bien, no hay que hacer nada. Abajo dice qué es cada uno.": [
  "{0} in the last {1} days from services that didn't start or closed on their own. If the PC runs fine, there's nothing to do. Below it says what each one is.",
  "{0} nos últimos {1} dias de serviços que não iniciaram ou fecharam sozinhos. Se o PC está bem, não precisa fazer nada. Abaixo diz o que é cada um.",
  "{0} ces {1} derniers jours, de services qui n'ont pas démarré ou se sont fermés tout seuls. Si le PC fonctionne bien, il n'y a rien à faire. Ci-dessous, ce qu'est chacun.",
  "{0} in den letzten {1} Tagen von Diensten, die nicht gestartet sind oder sich selbst beendet haben. Wenn der PC gut läuft, ist nichts zu tun. Unten steht, was jeder ist."
 ],
 "La protección de Windows que avisa si escribes tu contraseña en una web falsa. Casi siempre falla porque su driver (wtd) está desactivado; mientras tanto, ese aviso no funciona. No cambia el rendimiento.": [
  "The Windows protection that warns you if you type your password on a fake site. It almost always fails because its driver (wtd) is disabled; meanwhile, that warning doesn't work. It doesn't change performance.",
  "A proteção do Windows que avisa se você digitar sua senha num site falso. Quase sempre falha porque o driver dela (wtd) está desativado; enquanto isso, esse aviso não funciona. Não muda o desempenho.",
  "La protection de Windows qui vous avertit si vous tapez votre mot de passe sur un faux site. Elle échoue presque toujours parce que son pilote (wtd) est désactivé ; pendant ce temps, cet avertissement ne fonctionne pas. Ça ne change pas les performances.",
  "Der Windows-Schutz, der warnt, wenn du dein Passwort auf einer gefälschten Seite eingibst. Er schlägt fast immer fehl, weil sein Treiber (wtd) deaktiviert ist; solange funktioniert diese Warnung nicht. Die Leistung ändert sich nicht."
 ],
 "Ningún servicio importante falló.": [
  "No important service failed.",
  "Nenhum serviço importante falhou.",
  "Aucun service important n'a échoué.",
  "Kein wichtiger Dienst ist ausgefallen."
 ],
 "Red de las máquinas virtuales de Windows. Si no usas máquinas virtuales, no afecta.": [
  "Networking for Windows virtual machines. If you don't use virtual machines, it doesn't matter.",
  "Rede das máquinas virtuais do Windows. Se você não usa máquinas virtuais, não afeta.",
  "Réseau des machines virtuelles de Windows. Si vous n'utilisez pas de machines virtuelles, ça n'a aucun effet.",
  "Netzwerk der virtuellen Maschinen von Windows. Wenn du keine virtuellen Maschinen nutzt, hat es keine Auswirkung."
 ],
 "Diagnóstico ya no enseña los servicios que fallan sin afectar a nada (luafv, antitrampas, máquinas virtuales…): en «Servicios y drivers» solo salen los que sí importan.": [
  "Diagnostics no longer shows services that fail without affecting anything (luafv, anti-cheats, virtual machines…): \"Services and drivers\" only lists the ones that matter.",
  "O Diagnóstico não mostra mais os serviços que falham sem afetar nada (luafv, antitrapaças, máquinas virtuais…): em «Serviços e drivers» só aparecem os que importam.",
  "Le Diagnostic n'affiche plus les services qui échouent sans rien affecter (luafv, anti-triches, machines virtuelles…) : « Services et pilotes » ne montre que ceux qui comptent.",
  "Die Diagnose zeigt keine Dienste mehr, die ausfallen, ohne etwas zu beeinflussen (luafv, Anti-Cheats, virtuelle Maschinen…): Unter „Dienste und Treiber“ stehen nur die, die zählen."
 ]
};
const SAME = ["web threat defense"];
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
