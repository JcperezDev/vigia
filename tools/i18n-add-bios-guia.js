'use strict';
// Guía de BIOS para placas fuera del catálogo (AMD). node.exe tools/i18n-add-bios-guia.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  'AMD: Re-Size BAR y Above 4G Decoding se cambian en PCI Subsystem Settings; el perfil de la RAM (A-XMP, DOCP o EXPO, según la placa), en el menú de overclock. Sin catálogo de tu placa no se conoce su valor real: revisa la BIOS antes de decidir. El perfil de la RAM puede dar inestabilidad. No se aplican solos.': [
    'AMD: Re-Size BAR and Above 4G Decoding are changed in PCI Subsystem Settings; the RAM profile (A-XMP, DOCP or EXPO, depending on the board), in the overclocking menu. Without a catalog for your board its real value is unknown: check the BIOS before deciding. The RAM profile can cause instability. They are not applied automatically.',
    'AMD: Re-Size BAR e Above 4G Decoding são alterados em PCI Subsystem Settings; o perfil da RAM (A-XMP, DOCP ou EXPO, conforme a placa), no menu de overclock. Sem catálogo da sua placa, o valor real é desconhecido: confira a BIOS antes de decidir. O perfil da RAM pode causar instabilidade. Não são aplicados automaticamente.',
    "AMD : Re-Size BAR et Above 4G Decoding se modifient dans PCI Subsystem Settings ; le profil de la RAM (A-XMP, DOCP ou EXPO, selon la carte), dans le menu d'overclocking. Sans catalogue pour votre carte, sa valeur réelle est inconnue : vérifiez le BIOS avant de décider. Le profil de la RAM peut causer de l'instabilité. Rien n'est appliqué automatiquement.",
    'AMD: Re-Size BAR und Above 4G Decoding werden unter PCI Subsystem Settings geändert; das RAM-Profil (A-XMP, DOCP oder EXPO, je nach Mainboard) im Übertaktungsmenü. Ohne Katalog für dein Mainboard ist der tatsächliche Wert unbekannt: Prüfe das BIOS, bevor du entscheidest. Das RAM-Profil kann zu Instabilität führen. Nichts wird automatisch angewendet.'],
};
const es = JSON.parse(fs.readFileSync(path.join(dir, 'strings.json'), 'utf8').replace(/^\ufeff/, ''));
const all = new Set(Array.isArray(es) ? es : Object.keys(es));
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [k, tr] of Object.entries(T)) { if (!all.has(k)) throw Error('no está en strings.json: ' + k); data[k] = tr[i]; n++; }
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(lang, n);
});
