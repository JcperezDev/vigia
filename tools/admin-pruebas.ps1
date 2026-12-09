# Pruebas que solo corren con permisos de administrador, en una sola subida de UAC, sin ventanas:
#   1. Puente.exe --acl-test del candidato     2. node tools/installer-test.js     3. node tools/signing/signing-test.js
#   3b. node tools/svc-api-test.js (servicio de prueba con la API de Windows; no toca VigiaSensores)
#   4. (opcional, -InstalarDev) reinstala Vigia Dev con tools/dev-install.ps1
# Cada salida queda en -Salida\<nombre>.txt y un resumen en -Salida\resumen.txt (la última línea es "fin").
# No toca claves reales: signing-test usa claves de laboratorio en %TEMP%; installer-test instala solo en %TEMP%\vigia-test-*.
param(
    [Parameter(Mandatory)][string]$Repo,
    [Parameter(Mandatory)][string]$Candidato,
    [Parameter(Mandatory)][string]$Salida,
    [switch]$InstalarDev
)
$ErrorActionPreference = 'Continue'
New-Item -ItemType Directory -Force $Salida | Out-Null
$res = Join-Path $Salida 'resumen.txt'
function Anota($t) { Add-Content -Encoding UTF8 $res ("{0:HH:mm:ss} {1}" -f (Get-Date), $t) }
Set-Content -Encoding UTF8 $res ("{0:yyyy-MM-dd HH:mm:ss} inicio" -f (Get-Date))
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
Anota "administrador: $admin"
if (-not $admin) { Anota 'sin permisos: no se probó nada'; Anota 'fin'; exit 3 }

$node = Join-Path $env:ProgramFiles 'nodejs\node.exe'
function Corre($nombre, $exe, [string[]]$argv) {
    $out = Join-Path $Salida "$nombre.txt"
    $p = Start-Process $exe -ArgumentList $argv -WorkingDirectory $Repo -WindowStyle Hidden -PassThru -Wait `
        -RedirectStandardOutput $out -RedirectStandardError (Join-Path $Salida "$nombre.err.txt")
    $ult = (Get-Content $out -Tail 1 -ErrorAction SilentlyContinue)
    Anota "$nombre rc $($p.ExitCode) :: $ult"
}

Corre 'acl-test' (Join-Path $Candidato 'Puente.exe') @('--acl-test')
Corre 'installer-test' $node @('"' + (Join-Path $Repo 'tools\installer-test.js') + '"')
Corre 'signing-test' $node @('"' + (Join-Path $Repo 'tools\signing\signing-test.js') + '"')
Corre 'svc-api-test' $node @('"' + (Join-Path $Repo 'tools\svc-api-test.js') + '"')

if ($InstalarDev) {
    $dr = Join-Path $Salida 'dev-instalar.txt'
    & (Join-Path $Repo 'tools\dev-install.ps1') -Origen (Join-Path $Repo 'out\dev\Vigia') -Resultado $dr
    Anota "dev-instalar rc $LASTEXITCODE :: $((Get-Content $dr -Tail 1 -ErrorAction SilentlyContinue))"
}
Anota 'fin'
