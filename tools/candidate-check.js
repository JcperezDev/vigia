#!/usr/bin/env node
// Comprueba un candidato sin firmar (out/<versión>, de VIGIA_RELEASE_SIGN=fuera tools/release.sh) antes de llevarlo a firmar:
//   * salió de este código (candidato.txt: commit, y app/ no cambió desde él) y sus huellas son las que se probaron;
//   * el manifiesto cuadra con el zip y con Puente.exe (tamaño, SHA-256, versión), y Vigia-Setup.exe es el mismo Puente;
//   * la versión de Puente es la de Puente.csproj y es mayor que la de la última publicada, o igual solo si es el mismo archivo publicado;
//   * es la compilación pública (sin comandos de prueba ni servicio de sensores) y lleva la clave pública de Vigia;
//   * Vigia dentro del zip: versión, --install-check, arreglo de ubicación (LocationGuard, sin listas de redes ni BSSID).
// No usa ni abre ninguna clave privada. Uso: node tools/candidate-check.js [out/0.21.0]
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const V = /<Version>([^<]+)<\/Version>/.exec(fs.readFileSync(path.join(ROOT, 'app/Vigia/Vigia.csproj'), 'utf8'))[1];
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'out', V));
let ok = 0, fail = 0;
const check = (c, name, extra) => { if (c) { ok++; console.log('OK   ' + name); } else { fail++; console.log('FAIL ' + name + (extra ? '\n     ' + String(extra).slice(-600).replace(/\n/g, '\n     ') : '')); } };
const sh = (exe, args, o = {}) => { const r = spawnSync(exe, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, timeout: 120000, ...o }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
const git = (...a) => sh('git', ['-C', ROOT, ...a]);
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const fileVersion = f => sh('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `(Get-Item -LiteralPath '${f.replace(/'/g, "''")}').VersionInfo.FileVersion`]).out.trim();
const csprojVersion = txt => (/<Version>([^<]+)<\/Version>/.exec(txt) || [])[1];
const vcmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 4; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; };

// Version bumps alone must not hide loss of the self-update fix. This checks source, not real UAC behavior.
const elevationContract = require('./installer-elevation-contract.js');
const elevationFailures = elevationContract.validate(fs.readFileSync(path.join(ROOT, 'app/Puente/Setup.cs'), 'utf8'))
  .concat(elevationContract.validateProgram(fs.readFileSync(path.join(ROOT, 'app/Puente/Program.cs'), 'utf8')));
check(elevationFailures.length === 0, 'contrato fuente: precarga y salida segura de Puente al autoactualizarse', elevationFailures.join('\n'));
if (elevationFailures.length) process.exit(1);

const ZIP = `Vigia-${V}-win-x64.zip`;
const f = n => path.join(OUT, n);
for (const n of [ZIP, 'Puente.exe', 'Vigia-Setup.exe', 'vigia-manifest.json']) if (!fs.existsSync(f(n))) { console.error('Falta ' + f(n)); process.exit(2); }

console.log(`--- candidato ${V} en ${OUT}`);
// 1. de qué código salió
const cand = fs.existsSync(f('candidato.txt')) ? fs.readFileSync(f('candidato.txt'), 'utf8') : '';
const commit = (/^commit ([0-9a-f]{40})$/m.exec(cand) || [])[1];
check(!!commit && git('cat-file', '-e', commit + '^{commit}').code === 0, 'candidato.txt dice de qué commit salió' + (commit ? ` (${commit.slice(0, 7)})` : ''), cand || 'sin candidato.txt');
if (commit) {
  const d = git('diff', '--stat', commit, 'HEAD', '--', 'app', 'tools/release.sh');
  check(d.code === 0 && d.out.trim() === '', 'app/ y release.sh no cambiaron desde ese commit hasta HEAD (los binarios son de este código)', d.out);
  const dirty = git('status', '--porcelain', '--', 'app', 'tools/release.sh').out.trim();
  check(dirty === '', 'sin cambios sin commit en app/ ni release.sh', dirty);
}
// 2. huellas = las que se probaron
const sums = [...cand.matchAll(/^sha256 ([0-9a-f]{64}) \*(.+)$/gm)].map(m => [m[2].trim(), m[1]]);
check(sums.length === 4 && sums.every(([n, h]) => fs.existsSync(f(n)) && sha(f(n)) === h), 'las cuatro piezas son exactamente las compiladas y probadas (SHA-256 = candidato.txt)',
  sums.map(([n, h]) => `${n} ${h.slice(0, 12)} ahora ${fs.existsSync(f(n)) ? sha(f(n)).slice(0, 12) : '-'}`).join('\n'));

// 3. manifiesto
const m = JSON.parse(fs.readFileSync(f('vigia-manifest.json'), 'utf8'));
check(m.version === V && m.product === 'Vigia', `manifiesto de Vigia ${V}`, JSON.stringify(m));
check(m.package?.name === ZIP && m.package.size === fs.statSync(f(ZIP)).size && m.package.sha256?.toLowerCase() === sha(f(ZIP)), 'el manifiesto cuadra con el zip (nombre, tamaño, SHA-256)');
check(m.puente?.name === 'Puente.exe' && m.puente.size === fs.statSync(f('Puente.exe')).size && m.puente.sha256?.toLowerCase() === sha(f('Puente.exe')), 'el manifiesto cuadra con Puente.exe (tamaño, SHA-256)');
check(sha(f('Puente.exe')) === sha(f('Vigia-Setup.exe')), 'Vigia-Setup.exe es el mismo Puente.exe');

// 4. versión de Puente
const pvSrc = csprojVersion(fs.readFileSync(path.join(ROOT, 'app/Puente/Puente.csproj'), 'utf8'));
const pvBin = fileVersion(f('Puente.exe'));
check(vcmp(pvBin, pvSrc) === 0 && vcmp(m.puente?.version || '0', pvSrc) === 0, `Puente: binario ${pvBin}, Puente.csproj ${pvSrc}, manifiesto ${m.puente?.version}`);
const lastTag = git('describe', '--tags', '--abbrev=0', '--match', 'v[0-9]*').out.trim();
const pvLast = lastTag ? csprojVersion(git('show', `${lastTag}:app/Puente/Puente.csproj`).out) : null;
check(!pvLast || vcmp(pvSrc, pvLast) >= 0, `Puente ${pvSrc} no es menor que el de ${lastTag || '-'} (${pvLast || '-'})`);
if (pvLast && vcmp(pvSrc, pvLast) === 0) {
  // mismo número: solo vale si es el MISMO archivo que ya se publicó (release.sh lo reutiliza); nunca otro binario con el mismo número
  check(git('diff', '--quiet', lastTag, 'HEAD', '--', 'app/Puente').code === 0, 'mismo número que la última publicada: su código tampoco cambió');
  const sums = path.join(ROOT, 'out', lastTag.slice(1), 'SHA256SUMS.txt');
  const pub = fs.existsSync(sums) ? (/^([0-9a-f]{64}) \*Puente\.exe$/m.exec(fs.readFileSync(sums, 'utf8').replace(/\r/g, '')) || [])[1] : null;
  check(pub && pub === sha(f('Puente.exe')), `mismo número: Puente.exe es byte a byte el publicado en ${lastTag}`, pub ? `publicado ${pub}` : `no encuentro ${sums}`);
}

// 5. compilación pública
const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'vigia-cand-'));
try {
  const pexe = path.join(tmp, 'Puente.exe'); fs.copyFileSync(f('Puente.exe'), pexe);   // se prueba una copia
  check(sh(pexe, ['--as-user', 'x']).code === 2 && sh(pexe, ['--bogus']).code === 2, 'Puente.exe es la compilación pública (sin comandos de prueba; un argumento desconocido no instala)');
  // 6. Vigia dentro del zip
  const x = path.join(tmp, 'zip'); fs.mkdirSync(x);
  const t = sh('C:/Windows/System32/tar.exe', ['-x', '-f', f(ZIP), '-C', x]);
  check(t.code === 0 && fs.existsSync(path.join(x, 'Vigia.exe')), 'el zip se abre y trae Vigia.exe', t.out);
  const vexe = path.join(x, 'Vigia.exe');
  check(vcmp(fileVersion(vexe), V) === 0, `Vigia.exe es la ${V} (${fileVersion(vexe)})`);
  const data = path.join(tmp, 'datos'); fs.mkdirSync(data);
  const env = { ...process.env, VIGIA_DATA: data };
  // Desde 0.21.12 el Vigia.exe público pide administrador (manifiesto requireAdministrator). Sin consola elevada Windows
  // lo rechaza con 740 (EACCES en Node): eso se exige aquí como prueba de que el manifiesto manda, y las órdenes se
  // comprueban con el MISMO Vigia.dll del zip vía dotnet (sin manifiesto). Con consola elevada se lanza el .exe real.
  const exeBytes = fs.readFileSync(vexe);
  const needsAdmin = exeBytes.includes(Buffer.from('requireAdministrator', 'utf8'));
  const elevated = sh('C:/Windows/System32/fltmc.exe', []).code === 0;
  let run = (args) => sh(vexe, args, { env });
  if (needsAdmin && !elevated) {
    const r740 = spawnSync(vexe, ['--install-check'], { env, windowsHide: true, timeout: 30000 });
    check(r740.error && r740.error.code === 'EACCES', 'Vigia.exe exige administrador: sin consola elevada Windows lo rechaza (740) y no arranca');
    const dotnet = [path.join(process.env.USERPROFILE || '', '.dotnet', 'dotnet.exe'), 'C:/Program Files/dotnet/dotnet.exe'].find(p => fs.existsSync(p));
    const rc = path.join(tmp, 'fd.runtimeconfig.json');
    const fw = JSON.parse(fs.readFileSync(path.join(x, 'Vigia.runtimeconfig.json'), 'utf8')).runtimeOptions.includedFrameworks;
    fs.writeFileSync(rc, JSON.stringify({ runtimeOptions: { tfm: 'net10.0', frameworks: fw } }));
    check(!!dotnet, 'hay dotnet para comprobar el código del zip sin consola elevada');
    run = (args) => sh(dotnet, ['exec', '--runtimeconfig', rc, path.join(x, 'Vigia.dll'), ...args], { env });
    console.log('  (sin consola elevada: --install-check y --sensor-service se comprueban con el Vigia.dll del zip; con consola elevada se lanza el .exe)');
  }
  check(run(['--install-check']).code === 0, 'Vigia.exe --install-check');
  // 0.21.0 salió sin el servicio (orden desconocida, rc 2); desde 0.21.1 lo trae y fuera de SYSTEM se niega (rc 3)
  if (vcmp(V, '0.21.1') >= 0) check(run(['--sensor-service']).code === 3, 'trae el servicio SYSTEM de sensores y se niega a correr fuera de SYSTEM (--sensor-service rc 3)');
  else check(run(['--sensor-service']).code === 2, 'sin el servicio SYSTEM de sensores (--sensor-service es desconocido)');
  const dll = fs.readFileSync(path.join(x, 'Vigia.dll'));
  const has = s => dll.includes(Buffer.from(s, 'utf8')) || dll.includes(Buffer.from(s, 'utf16le'));
  check(has('LocationGuard') && has('Harden'), 'trae el arreglo de ubicación (LocationGuard.Harden)');
  check(!has('WlanGetNetworkBssList'), 'no llama a WlanGetNetworkBssList (redes vecinas y BSSID, que piden ubicación)');
  check(has('VIGIA_WIFI_SIGNAL'), 'la lectura de señal Wi-Fi viene apagada salvo VIGIA_WIFI_SIGNAL=1 (privacidad aún sin validar con Wi-Fi real)');
  // 7. nada que no deba ir: claves privadas, drivers que no sean el oficial ya publicado, servicio SYSTEM
  const all = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const q = path.join(d, e.name); e.isDirectory() ? walk(q) : all.push(q); } })(x);
  const rel = q => path.relative(x, q).split(path.sep).join('/');
  const keyFiles = all.filter(q => /\.(pem|key|pfx|p12|snk|dpapi)$/i.test(q)).map(rel);
  check(keyFiles.length === 0, 'el zip no trae archivos de clave (.pem, .key, .pfx, .p12, .snk, .dpapi)', keyFiles.join(', '));
  const pemRe = /-----BEGIN [A-Z ]*PRIVATE KEY-----[\sA-Za-z0-9+/=]{40,}-----END/;
  const withPem = [...all, f('Puente.exe')].filter(q => pemRe.test(fs.readFileSync(q).toString('latin1'))).map(q => q.startsWith(x) ? rel(q) : path.basename(q));
  check(withPem.length === 0, 'ningún archivo del zip ni Puente.exe contiene una clave privada en PEM', withPem.join(', '));
  const drv = all.map(rel).filter(r => /^drivers\//i.test(r) || /\.(sys|inf|cat)$/i.test(r));
  const pawnSrc = path.join(ROOT, 'app/Vigia/drivers/PawnIO_setup.exe');
  check(drv.length === 1 && drv[0] === 'drivers/PawnIO_setup.exe' && fs.existsSync(pawnSrc) && sha(path.join(x, drv[0])) === sha(pawnSrc)
    && (!lastTag || git('diff', '--quiet', lastTag, 'HEAD', '--', 'app/Vigia/drivers').code === 0),
    `drivers: solo el instalador oficial de PawnIO, idéntico al del repo y al de ${lastTag || '-'} (sin .sys, .inf ni drivers nuevos)`, drv.join(', '));
  const svc = all.map(rel).filter(r => /sensor.*\.exe$|servicio|service.*\.exe$/i.test(r));
  check(svc.length === 0, 'ningún ejecutable de servicio de sensores en el zip', svc.join(', '));
  const pk = (/const string PublicKey = "([^"]+)"/.exec(fs.readFileSync(path.join(ROOT, 'app/Vigia/Updates.cs'), 'utf8')) || [])[1];
  const pkP = (/const string PublicKey = "([^"]+)"/.exec(fs.readFileSync(path.join(ROOT, 'app/Puente/Program.cs'), 'utf8')) || [])[1];
  check(!!pk && pk === pkP && has(pk), 'Vigia lleva la misma clave pública que Puente (la de confianza)');
  // claves de relevo: solo las registradas en tools/signing/claves-publicas (vigia-<nombre>.publica.txt del equipo de
  // firma, con huella comprobada), iguales en Puente y Vigia y presentes en Vigia.dll compilado; nunca una de laboratorio.
  // (Que Puente.exe confía en ellas lo prueba la firma: firmar-fuera.ps1 / --sign-release verifican con el Puente de la versión.)
  const relevo = require('./signing/preparar-relevo.js');
  const next = s => ((/NextKeys\s*=\s*\[([^\]]*)\]/.exec(s) || [])[1] || '').split(',').map(x => x.trim().replace(/^"|"$/g, '')).filter(Boolean);
  const nP = next(fs.readFileSync(path.join(ROOT, 'app/Puente/Program.cs'), 'utf8'));
  const nV = next(fs.readFileSync(path.join(ROOT, 'app/Vigia/Updates.cs'), 'utf8'));
  let approved = [], apErr = '';
  try { approved = relevo.approvedKeys(ROOT); } catch (e) { apErr = e.message; }
  const unknown = nP.filter(k => !approved.some(a => a.pub === k));
  check(!apErr && JSON.stringify(nP) === JSON.stringify(nV) && unknown.length === 0 && nP.every(has),
    nP.length ? `claves de relevo registradas (${nP.map(k => (approved.find(a => a.pub === k) || {}).nombre + ' ' + relevo.huella(k).slice(0, 16)).join(', ')}), iguales en Puente y Vigia y dentro de Vigia.dll compilado`
      : 'sin claves de relevo (NextKeys vacío en Puente y Vigia): ninguna clave de laboratorio se coló',
    apErr || (unknown.length ? `${unknown.length} clave(s) de relevo sin registrar en tools/signing/claves-publicas` : ''));
} finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { } }

console.log(`\ncandidate-check: ${ok} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
