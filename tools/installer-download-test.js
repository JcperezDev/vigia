// Prueba la descarga de Puente contra un servidor local que, como GitHub, acepta pedir un trozo (Range).
// Sin admin: usa la compilación de pruebas (out/installer-test/Installer-test.exe, ver tools/installer-test.js) y una carpeta temporal.
//   node tools/installer-download-test.js
// Caso que rompió la 0.21.1 desde la 0.21.0: en la carpeta de descargas quedaba la firma vieja (88 bytes); la nueva mide
// 670; Puente creía que era una descarga a medias, pedía desde el byte 88 y pegaba el resto: firma mezclada.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), crypto = require('crypto');
const { spawnSync, spawn } = require('child_process');
const repo = path.resolve(__dirname, '..');
const PT = process.env.PUENTE_TEST_EXE || path.join(repo, 'out', 'installer-test', 'Installer-test.exe');
if (!fs.existsSync(PT)) { console.error('Falta ' + PT + ' (dotnet build app/Puente/Puente.csproj -c Release -r win-x64 -p:PuenteTest=true -o out/installer-test)'); process.exit(2); }

let ok = 0, fail = 0;
const check = (c, msg, extra) => { if (c) { ok++; console.log('OK   ' + msg); } else { fail++; console.log('FAIL ' + msg + (extra ? '\n     ' + extra : '')); } };

const nuevo = Buffer.from('vigia-firma-ed25519 1\n' + 'declaracion ' + crypto.randomBytes(450).toString('base64') + '\nfirma ' + crypto.randomBytes(64).toString('base64') + '\n');
const grande = crypto.randomBytes(300000);
let pedidos = [];
const srv = http.createServer((req, res) => {
  const body = req.url.startsWith('/grande') ? grande : nuevo;
  pedidos.push(req.headers.range || 'todo');
  const m = /^bytes=(\d+)-$/.exec(req.headers.range || '');
  if (m) { const from = +m[1]; res.writeHead(206, { 'Content-Length': body.length - from, 'Content-Range': `bytes ${from}-${body.length - 1}/${body.length}` }); return res.end(body.subarray(from)); }
  res.writeHead(200, { 'Content-Length': body.length }); res.end(body);
});

(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'puente-dl-'));
  // spawnSync bloquearía el servidor de este mismo proceso: se espera al hijo sin bloquear
  const run = (url, dest, size, env = {}) => new Promise(r => {
    const c = spawn(PT, ['--test-download', url, dest, String(size)], { env: { ...process.env, ...env } });
    let out = ''; c.stdout.on('data', d => out += d); c.stderr.on('data', d => out += d);
    c.on('close', code => r({ code, out }));
  });
  try {
    // 1) firma vieja completa (88 bytes) con el mismo nombre: se baja entera, sin pedir trozos
    const d1 = path.join(tmp, 'vigia-manifest.json.sig');
    fs.writeFileSync(d1, crypto.randomBytes(64).toString('base64'));
    pedidos = [];
    let r = await run(base + '/sig', d1, nuevo.length);
    check(r.code === 0 && fs.readFileSync(d1).equals(nuevo), 'una firma vieja más corta en el sitio no se toma por descarga a medias', r.out);
    check(pedidos.length === 1 && pedidos[0] === 'todo', 'se pidió el archivo entero, no desde el byte 88', JSON.stringify(pedidos));
    check(!fs.existsSync(d1 + '.parcial'), 'no queda .parcial al terminar');

    // 2) lo mismo con un archivo viejo más grande que el nuevo
    fs.writeFileSync(d1, crypto.randomBytes(2000));
    r = await run(base + '/sig', d1, nuevo.length);
    check(r.code === 0 && fs.readFileSync(d1).equals(nuevo), 'un archivo viejo más grande se reemplaza entero', r.out);

    // 3) corte de verdad a mitad: el siguiente intento sigue desde donde quedó y el resultado es idéntico
    const d3 = path.join(tmp, 'Vigia-x-win-x64.zip');
    pedidos = [];
    r = await run(base + '/grande', d3, grande.length, { PUENTE_TEST_CUT: '100000' });
    check(r.code === 0 && fs.existsSync(d3) && fs.readFileSync(d3).equals(grande), 'tras un corte a mitad, la descarga reanuda y queda idéntica', r.out);
    check(pedidos.length === 2 && pedidos[0] === 'todo' && /^bytes=\d+-$/.test(pedidos[1]) && +pedidos[1].slice(6, -1) >= 100000, 'el reintento pidió solo lo que faltaba', JSON.stringify(pedidos));

    // 4) un .parcial que sobró de antes y ya es tan grande como el archivo: se descarta y se baja de nuevo
    const d4 = path.join(tmp, 'Puente.exe.sig');
    fs.writeFileSync(d4 + '.parcial', crypto.randomBytes(nuevo.length));
    r = await run(base + '/sig', d4, nuevo.length);
    check(r.code === 0 && fs.readFileSync(d4).equals(nuevo) && !fs.existsSync(d4 + '.parcial'), 'un .parcial del mismo tamaño que sobró de antes no se usa', r.out);
  } finally {
    srv.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log(`installer-download-test: ${ok} OK, ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})();
