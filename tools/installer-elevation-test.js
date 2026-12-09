'use strict';
// No UAC, install, registry or signing keys. Production Elevate/Preload extracted
// verbatim except the runas launch settings, replaced ONLY in the lab source.
const fs = require('fs'), path = require('path'), cp = require('child_process'), assert = require('assert');
const root = path.resolve(__dirname, '..');
const { validate } = require('./installer-elevation-contract');
const source = fs.readFileSync(path.join(root, 'app/Puente/Setup.cs'), 'utf8');
assert.deepStrictEqual(validate(source), []);
let checks = 1;
const rejects = (s, name) => { assert(validate(s).length, name); checks++; };
rejects(source.replace(/Preload\("System.Collections.NonGeneric"[^;]+;/, ''), 'missing preload');
rejects(source.replace('Environment.Exit(code);', ''), 'missing exit');
rejects(source.replace('var p = Process.Start(new ProcessStartInfo(me, args)', 'using var p = Process.Start(new ProcessStartInfo(me, args)'), 'implicit disposal');
rejects(source.replace('p.WaitForExit();', ''), 'missing wait');
rejects(source.replace('hold?.Dispose();', ''), 'missing hold release');
rejects(source.replace('Assembly.Load(n)', 'Assembly.GetExecutingAssembly()'), 'no assembly loading');
const pre = /Preload\("System.Collections.NonGeneric"[^;]+;/.exec(source)[0];
rejects(source.replace(pre, '').replace('p.WaitForExit();', 'p.WaitForExit();' + pre), 'preload too late');
console.log(`contract mutations: ${checks} OK`);
// Execute the actual candidate-check entrypoint without a candidate or filesystem writes.
const vm = require('vm');
const candidate = fs.readFileSync(path.join(__dirname, 'candidate-check.js'), 'utf8');
for (const [label, setup, expected] of [['regression', source.replace('Environment.Exit(code);', ''), 1], ['fixed', source, 2]]) {
  let exit;
  const fakeFs = { ...fs, readFileSync: (p, ...a) => String(p).endsWith('Setup.cs') ? setup : fs.readFileSync(p, ...a), existsSync: () => false };
  try {
    vm.runInNewContext(candidate, { __dirname, Buffer, console: {log(){}, error(){}}, require: n => n === 'fs' ? fakeFs : require(n), process: {argv:['node','candidate-check'], exit: n => {exit=n; throw new Error('test-exit');}} });
  } catch(e) { if (e.message !== 'test-exit') throw e; }
  assert.strictEqual(exit, expected, `candidate-check ${label}: reject broken source before files; fixed proceeds to missing-files check`);
}
console.log('candidate-check integration: 2 OK');
const dir = path.join(root, 'out/elevation-lab');
fs.mkdirSync(dir, { recursive: true });
const start = source.indexOf('    static int? Elevate()');
const end = source.indexOf('    static string? ArgAfter', start);
let extracted = source.slice(start, end);
assert(extracted.includes('UseShellExecute = true, Verb = "runas"'));
extracted = extracted.replace('UseShellExecute = true, Verb = "runas"', 'UseShellExecute = false, Verb = ""');
const cs = `using System; using System.IO; using System.Linq; using System.Diagnostics; using System.ComponentModel;
static class Native { public static bool IsAdmin => false; }
static class Layout { public static bool Test => false; public static string Root => AppContext.BaseDirectory; public static bool Under(string p,string r) => true; }
static class Ui { public static bool Active => false; public static void Start() { throw new Exception("Unexpected UI"); } public static void Choose(params string[] s) { throw new Exception("Unexpected UI"); } }
static class Program {
static string[] _args = []; static bool _quiet = false;
static int Main(string[] args) {
 if(args.Contains("--elevated")) {
  var me=Environment.ProcessPath!;
  File.Move(me, me+".old");
  File.Copy(args[0], me);
  File.WriteAllText(args[1], "renamed running exe and replaced with different bytes");
  return 37;
 }
 _args=args;
 var code=Elevate();
 File.WriteAllText(args[1]+".returned", "unsafe return reached");
 return code ?? 99;
}
${extracted}
}`;
fs.writeFileSync(path.join(dir, 'Program.cs'), cs);
fs.writeFileSync(path.join(dir, 'Lab.csproj'), `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable><RuntimeIdentifier>win-x64</RuntimeIdentifier><SelfContained>true</SelfContained><PublishSingleFile>true</PublishSingleFile><EnableCompressionInSingleFile>true</EnableCompressionInSingleFile></PropertyGroup></Project>`);
const dotnet = path.join(process.env.USERPROFILE, '.dotnet/dotnet.exe');
const build = cp.spawnSync(dotnet, ['publish', path.join(dir, 'Lab.csproj'), '-c', 'Release', '-o', path.join(dir, 'published'), '-nologo', '-v', 'q'], {encoding:'utf8', timeout:180000, windowsHide:true});
process.stdout.write((build.stdout || '') + (build.stderr || ''));
assert.strictEqual(build.status, 0, 'lab build');
const published = path.join(dir, 'published/Lab.exe');
const runDir = fs.mkdtempSync(path.join(dir, 'run-'));
const exe = path.join(runDir, 'Lab.exe'), replacement = path.join(runDir, 'replacement.exe'), evidence = path.join(runDir, 'evidence.txt');
fs.copyFileSync(published, exe);
fs.writeFileSync(replacement, Buffer.concat([fs.readFileSync(published), Buffer.from('benign replacement fixture')]));
const run = cp.spawnSync(exe, [replacement, evidence], {encoding:'utf8', timeout:30000, windowsHide:true});
assert.strictEqual(run.status, 37, JSON.stringify(run));
assert.strictEqual(fs.readFileSync(evidence, 'utf8'), 'renamed running exe and replaced with different bytes');
assert(fs.readFileSync(exe).equals(fs.readFileSync(replacement)), 'running parent exe was replaced');
assert(!fs.existsSync(evidence+'.returned'), 'Environment.Exit bypasses return to caller');
console.log('lab: 4 OK (child replaced running parent exe; parent exit=37; replacement bytes match; no return to caller)');
console.log('LIMIT: extracted method with non-UAC launch; not the production Puente binary, trimming or real installation.');
