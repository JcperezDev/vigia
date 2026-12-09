// Prueba de administrador: Puente registra el servicio de los sensores con advapi32 (no con sc.exe) y debe dejar lo
// mismo que dejaba sc.exe: arranque automático, cuenta LocalSystem, ruta con comillas, descripción y reinicio si se cae.
//
//   node tools/svc-api-test.js        (consola de administrador; lo corre tools/admin-pruebas.ps1)
//
// Usa un servicio de nombre «VigiaPrueba-xxxxxxxx» que nunca arranca (apunta a un archivo que no existe) y se quita
// al terminar. No toca «VigiaSensores» ni «VigiaSensoresDev».
'use strict';
const { spawnSync } = require('child_process');
const path = require('path');
const crypto = require('crypto');

const repo = path.resolve(__dirname, '..');
const PT = process.env.PUENTE_TEST_EXE || path.join(repo, 'out', 'installer-test', 'Installer-test.exe');
const SC = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'sc.exe');
let ok = 0, fail = 0;
function check(c, what, extra) {
  if (c) { ok++; console.log('OK   ' + what); }
  else { fail++; console.log('FAIL ' + what + (extra ? '\n       ' + String(extra).trim().split('\n').slice(-8).join('\n       ') : '')); }
}
const run = (exe, args) => spawnSync(exe, args, { encoding: 'utf8', windowsHide: true });

const name = 'VigiaPrueba-' + crypto.randomBytes(4).toString('hex');
const exe1 = 'C:\\Program Files\\VigiaPrueba\\no existe\\Vigia.exe';
const exe2 = 'C:\\Program Files\\VigiaPrueba\\otra\\Vigia.exe';
try {
  const r = run(PT, ['--svc-test', name, exe1, exe2]);
  check(r.status === 0 && /existe-antes False/.test(r.stdout) && /creado True/.test(r.stdout), 'crea el servicio con la API de Windows', r.stdout + r.stderr);
  const qc = run(SC, ['qc', name]).stdout || '';
  check(/:\s*2\s+AUTO_START/.test(qc), 'arranque automático', qc);
  check(/:\s*LocalSystem\b/i.test(qc), 'cuenta LocalSystem', qc);
  check(qc.includes('"' + exe2 + '" --sensor-service'), 'reapuntado a la segunda ruta, entre comillas', qc);
  check(/Prueba de Vigia 2/.test(qc), 'nombre visible actualizado', qc);
  check(/:\s*10\s+WIN32_OWN_PROCESS/.test(qc), 'proceso propio', qc);
  const qd = run(SC, ['qdescription', name]).stdout || '';
  check(/Descripción de prueba 2\.|Descripci.n de prueba 2\./.test(qd), 'descripción puesta', qd);
  const qf = run(SC, ['qfailure', name]).stdout || '';
  check(/86400/.test(qf) && (qf.match(/RESTART/g) || []).length >= 2 && /60000/.test(qf), 'si se cae, vuelve a los 60 s (dos veces) y el contador se reinicia al día', qf);
  const st = run(SC, ['query', name]).stdout || '';
  check(/STOPPED/.test(st), 'no arrancó (prueba sin binario)', st);
} finally {
  const d = run(PT, ['--svc-test-delete', name]);
  check(d.status === 0 && /quitado True/.test(d.stdout), 'servicio de prueba quitado', d.stdout + d.stderr);
  check(run(SC, ['query', name]).status !== 0, 'ya no existe en Windows');
}
console.log(`\n${ok} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
