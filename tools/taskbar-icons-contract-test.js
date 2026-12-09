// Catálogo embebido: preferencias nuevas sin reciclar IDs ni operaciones de copias antiguas.
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const cat = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../app/Vigia/tweaks.json'), 'utf8').replace(/^\uFEFF/, ''));
const get = id => cat.find(c => c.id === id);
const icons = get('taskbar-icons');
assert.ok(icons, 'falta la opción independiente de solo iconos de aplicaciones');
assert.equal(icons.group, 'Personalizar');
assert.equal(icons.status, 'optional');
assert.equal(icons.minBuild, 26100);
assert.ok(icons.ask && /Deshacer/.test(icons.ask));
assert.deepEqual(icons.ops.map(o => [o.name, o.type, o.value]), [['TaskbarGlomLevel', 'dword', 0], ['MMTaskbarGlomLevel', 'dword', 0]]);
assert.ok(icons.ops.every(o => o.reg === 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced'));
assert.deepEqual(get('taskbar-nogroup').ops.map(o => [o.name, o.type, o.value]), [['TaskbarGlomLevel', 'dword', 2], ['MMTaskbarGlomLevel', 'dword', 2]], 'el ID histórico sigue significando ventanas con nombre');
for (const id of ['desktop-thispc', 'desktop-controlpanel', 'desktop-userfolder']) {
  const c = get(id);
  assert.ok(c && c.retired && c.status === 'deprecated' && c.autoUndo === false, id + ': retirar sin deshacer automáticamente');
  assert.equal(c.ops.length, 1);
  assert.equal(c.ops[0].value, 0, 'conservar operación de snapshots antiguos');
}
console.log('OK catálogo: solo iconos independiente, ID antiguo intacto, escritorio retirado sin deshacer automático');
