'use strict';
// Source contract, not a real UAC/self-update test. Shared by candidate-check.
const fs = require('fs');
const path = require('path');
function validate(source) {
  // Remove comments so explanations cannot satisfy the executable contract.
  const s = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const body = /static int\? Elevate\(\)([\s\S]*?)static string QuoteArg/.exec(s)?.[1] || '';
  const failures = [];
  const need = (c, n) => { if (!c) failures.push(n); };
  const pre = body.indexOf('Preload('), start = body.indexOf('Process.Start(');
  need(pre >= 0 && pre < start, 'precarga antes de Process.Start/runas');
  for (const name of ['System.Collections.NonGeneric', 'System.Net.Http', 'System.ComponentModel.Primitives'])
    need(body.slice(pre, start).includes('"' + name + '"'), 'precarga ' + name);
  need(/System\.Reflection\.Assembly\.Load\(n\)/.test(body), 'Preload carga ensamblados');
  need(!/using\s+(?:var\s+)?p\s*=/.test(body), 'no Dispose implícito del hijo tras reemplazar exe');
  need(/p\.WaitForExit\(\);\s*var code = p\.ExitCode;\s*hold\?\.Dispose\(\);\s*Environment\.Exit\(code\);\s*return code;/.test(body), 'salida directa con código del hijo y liberación de hold');
  need(/if \(p is null\) return 1;/.test(body), 'hijo nulo devuelve 1');
  need(/e\.NativeErrorCode == 1223/.test(body) && /return 1223;/.test(body), 'cancelación UAC conserva 1223');
  // Una sola ventana: el Puente sin permisos no abre la suya antes del UAC (salían dos, una vacía).
  need(/static bool NeedsElevation\(bool admin, bool test, string\[\] args\) => !admin && !test && !args\.Contains\("--elevated"\);/.test(s), 'NeedsElevation: sin admin, fuera de pruebas y sin --elevated');
  const cancel = body.slice(body.indexOf('NativeErrorCode == 1223'));
  need(/if \(!_quiet && !Ui\.Active\) Ui\.Start\(\);[\s\S]*?Ui\.Choose\("No se dio permiso"/.test(cancel), 'al cancelar el UAC abre la ventana para avisar');
  return failures;
}
function validateProgram(source) {
  const s = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const failures = [];
  const starts = s.match(/Ui\.Start\(\)/g) || [];
  if (starts.length !== 2) failures.push('Program.cs abre la ventana al empezar y solo si falla (' + starts.length + ')');
  if (!/if \(!cli && !_quiet && !Ui\.Active\) Ui\.Start\(\);\s*Ui\.Lock\(false\);/.test(s)) failures.push('un fallo antes del UAC abre la ventana para avisar');
  if (!/else if \(!_quiet && !WillElevate\(args\)\) Ui\.Start\(\);/.test(s)) failures.push('Program.cs no abre la ventana si va a pedir el UAC');
  return failures;
}
module.exports = { validate, validateProgram };
if (require.main === module) {
  const source = fs.readFileSync(process.argv[2] || path.join(__dirname, '../app/Puente/Setup.cs'), 'utf8');
  const failures = validate(source).concat(validateProgram(fs.readFileSync(path.join(__dirname, '../app/Puente/Program.cs'), 'utf8')));
  failures.forEach(n => console.error('FAIL ' + n));
  console.log(`installer-elevation-contract: ${failures.length ? 'FAIL' : 'OK'}`);
  process.exitCode = failures.length ? 1 : 0;
}
