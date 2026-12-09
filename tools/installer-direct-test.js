// Prueba el plan B de Puente cuando la API de GitHub no contesta bien (cupo de 60 consultas/hora): la versión sale de la
// redirección de /releases/latest y el tamaño de cada archivo de un HEAD. Servidor local, sin admin.
//   node tools/installer-direct-test.js
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const { spawn } = require('child_process');
const repo = path.resolve(__dirname, '..');
const PT = process.env.PUENTE_TEST_EXE || path.join(repo, 'out', 'installer-test', 'Installer-test.exe');
if (!fs.existsSync(PT)) { console.error('Falta ' + PT + ' (dotnet build app/Puente/Puente.csproj -c Release -r win-x64 -p:PuenteTest=true -o out/installer-test)'); process.exit(2); }

let ok = 0, fail = 0;
const check = (c, msg, extra) => { if (c) { ok++; console.log('OK   ' + msg); } else { fail++; console.log('FAIL ' + msg + (extra ? '\n     ' + extra : '')); } };

const SIZE = 415;
let latest = '/JcperezDev/vigia/releases/tag/v9.9.9';
const srv = http.createServer((req, res) => {
  if (req.url === '/JcperezDev/vigia/releases/latest') { res.writeHead(302, { Location: latest }); return res.end(); }
  if (req.url === '/JcperezDev/vigia/releases/download/v9.9.9/vigia-manifest.json') { res.writeHead(200, { 'Content-Length': SIZE }); return res.end(req.method === 'HEAD' ? undefined : Buffer.alloc(SIZE)); }
  res.writeHead(404); res.end();
});

(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  // spawnSync bloquearía el servidor de este mismo proceso: se espera al hijo sin bloquear
  const run = name => new Promise(r => {
    const c = spawn(PT, ['--test-latest-direct', base, name], { timeout: 60000 });   // si se cuelga, se mata y cuenta como fallo
    let out = '';
    c.stdout.on('data', d => out += d); c.stderr.on('data', d => out += d);
    c.on('close', code => r({ code, out }));
  });
  try {
    let r = await run('vigia-manifest.json');
    check(r.code === 0 && r.out.includes('version=9.9.9 size=' + SIZE), 'sin la API: versión de la redirección y tamaño del HEAD', r.out);
    check(r.out.includes('url=' + base + '/JcperezDev/vigia/releases/download/v9.9.9/vigia-manifest.json'), 'sin la API: el archivo se pide a la versión exacta, no a «latest»', r.out);
    r = await run('no-existe.zip');
    check(r.code !== 0, 'sin la API: un archivo que la versión no trae da error', r.out);
    latest = 'https://evil.example/JcperezDev/vigia/releases/tag/v9.9.9';
    r = await run('vigia-manifest.json');
    check(r.code !== 0, 'sin la API: una redirección a otro sitio no cuenta', r.out);
  } finally { srv.close(); }
  console.log(`installer-direct-test: ${ok} OK, ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})();
