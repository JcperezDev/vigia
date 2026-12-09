// Prueba sin administrador del rastro que deja Puente al instalar: la lista de procesos nuevos ve un hijo
// recién abierto y quién lo abrió. Es lo que hace falta para saber qué abrió un panel ajeno durante una instalación.
//
//   node tools/rastro-test.js            (compila el Puente de pruebas en %TEMP% y lo prueba)
//
// Solo abre PING.EXE a 127.0.0.1 (sin red de fuera) como hijo de prueba y lo cierra. Sale con 1 si algo falla.
'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const repo = path.resolve(__dirname, '..');
const DOTNET = path.join(process.env.DOTNET_ROOT || path.join(process.env.USERPROFILE, '.dotnet'), 'dotnet.exe');
const outDir = fs.mkdtempSync(path.join(process.env.TEMP || os.tmpdir(), 'vigia-rastro-'));
let ok = 0, fail = 0;
function check(c, what, extra) { if (c) { ok++; console.log('OK   ' + what); } else { fail++; console.log('FAIL ' + what + (extra ? '\n       ' + String(extra).trim() : '')); } }
try {
  const b = spawnSync(fs.existsSync(DOTNET) ? DOTNET : 'dotnet', ['build', path.join(repo, 'app', 'Puente', 'Puente.csproj'), '-c', 'Release', '-r', 'win-x64',
    '-p:PuenteTest=true', '-o', outDir, '-v:q', '-nologo', '-nodeReuse:false'], { encoding: 'utf8', windowsHide: true });
  if (b.status !== 0) { console.error('no compiló el Puente de pruebas\n' + b.stdout + b.stderr); process.exit(2); }
  const ping = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'PING.EXE');
  const r = spawnSync(path.join(outDir, 'Installer-test.exe'), ['--proc-test', ping, '-n 3 127.0.0.1'], { encoding: 'utf8', windowsHide: true, timeout: 30000 });
  const out = (r.stdout || '') + (r.stderr || '');
  check(r.status === 0, 'la lista de procesos nuevos ve el hijo con su padre', out);
  check(/^PING\.EXE \d+ \(padre Installer-test\.exe \d+\)$/m.test(out), 'el registro dice nombre, pid y padre', out);
  // y la instalación lo usa (si alguien lo quita, esta prueba lo dice)
  const setup = fs.readFileSync(path.join(repo, 'app', 'Puente', 'Setup.cs'), 'utf8');
  check(/NuevosProcesos\("al activar", seen\)/.test(setup) && /NuevosProcesos\("al abrir Vigia", seen\)/.test(setup) && /Paso\("sensores"\)/.test(setup),
    'Activate y la apertura de Vigia anotan pasos y procesos nuevos');
} finally { try { fs.rmSync(outDir, { recursive: true, force: true }); } catch { } }
console.log(`\nrastro-test: ${ok} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
