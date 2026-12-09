<#
  Vigia Dev: instala (o quita) la Vigia de pruebas en ESTE PC. Lo lanza tools/dev.sh con un «Sí» de UAC.
  Sin firma, sin Puente, sin GitHub: es para probar rápido en el hardware real antes de preparar una versión pública.

    -Origen <carpeta>     compilación dev (out/dev/Vigia). Tiene que responder «--canal» = dev (rc 10).
    -Resultado <archivo>  donde se escribe qué pasó (lo lee tools/dev.sh).
    -Quitar               quita servicio, carpeta y acceso directo. Los datos de %LOCALAPPDATA%\VigiaDev se quedan.

  Qué toca: %ProgramFiles%\VigiaDev\app (solo SYSTEM y Administradores escriben, como la pública), el servicio
  «VigiaSensoresDev» (LocalSystem, solo lectura de sensores, igual que el de la pública) y el acceso directo
  «Vigia Dev» del menú Inicio. No toca %ProgramFiles%\Vigia, el servicio VigiaSensores, ni los datos de la pública.
  Solo cierra procesos Vigia.exe que corran desde %ProgramFiles%\VigiaDev.
  Códigos: 0 bien · 1 problema · 2 uso · 3 sin administrador · 4 la compilación no es dev.
#>
param([string]$Origen, [string]$Resultado, [switch]$Quitar)
$ErrorActionPreference = 'Stop'
$Root = Join-Path $env:ProgramFiles 'VigiaDev'
$App = Join-Path $Root 'app'
$Svc = 'VigiaSensoresDev'
$Lnk = Join-Path ([Environment]::GetFolderPath('CommonPrograms')) 'Vigia Dev.lnk'
$sc = Join-Path $env:SystemRoot 'System32\sc.exe'
$icacls = Join-Path $env:SystemRoot 'System32\icacls.exe'
$log = New-Object System.Collections.Generic.List[string]
function W([string]$t) { $log.Add("$(Get-Date -Format HH:mm:ss) $t") }
function Fin([int]$rc) {
    W "rc $rc"
    if ($Resultado) { [IO.File]::WriteAllLines($Resultado, $log, (New-Object Text.UTF8Encoding $false)) }
    exit $rc
}
function SvcState { $s = Get-Service $Svc -ErrorAction SilentlyContinue; if ($s) { "$($s.Status)" } else { 'no existe' } }
function StopDev {
    if (Get-Service $Svc -ErrorAction SilentlyContinue) {
        & $sc stop $Svc | Out-Null
        for ($i = 0; $i -lt 40 -and (SvcState) -ne 'Stopped'; $i++) { Start-Sleep -Milliseconds 250 }
    }
    $pref = $Root.TrimEnd('\') + '\'
    Get-CimInstance Win32_Process -Filter "Name='Vigia.exe'" | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($pref, [StringComparison]::OrdinalIgnoreCase) } |
        ForEach-Object { W "cierro Vigia Dev (pid $($_.ProcessId))"; Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Milliseconds 500
}

try {
    $id = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
    if (-not $id.IsInRole([Security.Principal.SecurityIdentifier]'S-1-5-32-544')) { W 'hace falta administrador'; Fin 3 }

    if ($Quitar) {
        StopDev
        if (Get-Service $Svc -ErrorAction SilentlyContinue) { & $sc delete $Svc | Out-Null; W 'servicio VigiaSensoresDev quitado' }
        if (Test-Path $Root) { Remove-Item $Root -Recurse -Force; W "carpeta $Root quitada" }
        if (Test-Path $Lnk) { Remove-Item $Lnk -Force; W 'acceso directo quitado' }
        W "queda: servicio=$(SvcState) carpeta=$(Test-Path $Root) (datos en %LOCALAPPDATA%\VigiaDev sin tocar)"
        Fin 0
    }

    if (-not $Origen -or -not (Test-Path (Join-Path $Origen 'Vigia.exe'))) { W 'uso: -Origen <carpeta con Vigia.exe>'; Fin 2 }
    $Origen = (Resolve-Path $Origen).Path
    if (-not (Test-Path $Root)) { New-Item -ItemType Directory $Root | Out-Null }
    $nuevo = Join-Path $Root 'app.nuevo'
    if (Test-Path $nuevo) { Remove-Item $nuevo -Recurse -Force }
    # Primero la copia y después la comprobación, y sobre la copia: la carpeta de origen (out/dev) la puede cambiar
    # cualquier programa del usuario, así que con permisos de administrador no se ejecuta nada desde ahí.
    # La copia no lleva sus permisos: hereda los de Program Files (usuarios solo leen y ejecutan).
    Copy-Item $Origen $nuevo -Recurse
    & $icacls $Root /setowner '*S-1-5-32-544' /T /C /Q | Out-Null
    & $icacls $Root /reset /T /C /Q | Out-Null
    $p = Start-Process (Join-Path $nuevo 'Vigia.exe') -ArgumentList '--canal' -PassThru -Wait -WindowStyle Hidden
    if ($p.ExitCode -ne 10) { Remove-Item $nuevo -Recurse -Force; W "la compilación no es dev (--canal rc $($p.ExitCode)); no se instala"; Fin 4 }

    StopDev
    if (Test-Path $App) { Remove-Item $App -Recurse -Force }
    Rename-Item $nuevo 'app'
    $exe = Join-Path $App 'Vigia.exe'
    $commit = if (Test-Path (Join-Path $App 'dev-commit.txt')) { (Get-Content (Join-Path $App 'dev-commit.txt') -Raw).Trim() } else { '?' }
    W "copiada en $App (commit $commit)"

    $bin = "`"$exe`" --sensor-service"
    # New-Service y no sc.exe: Windows PowerShell rompe las comillas de binPath al pasarlas a un programa (sc 1639)
    if (Get-Service $Svc -ErrorAction SilentlyContinue) {
        & $sc delete $Svc | Out-Null
        for ($i = 0; $i -lt 40 -and (Get-Service $Svc -ErrorAction SilentlyContinue); $i++) { Start-Sleep -Milliseconds 250 }
    }
    try {
        New-Service -Name $Svc -BinaryPathName $bin -DisplayName 'Sensores de Vigia Dev' -StartupType Automatic `
            -Description 'Vigia de pruebas (Dev): lee la temperatura para Vigia Dev mientras está abierta. Solo lectura.' | Out-Null
    } catch { W "registrar el servicio falló: $($_.Exception.Message)"; Fin 1 }
    & $sc failure $Svc reset= 86400 actions= restart/60000/restart/60000// | Out-Null
    & $sc start $Svc | Out-Null
    for ($i = 0; $i -lt 40 -and (SvcState) -ne 'Running'; $i++) { Start-Sleep -Milliseconds 250 }
    $st = Get-CimInstance Win32_Service -Filter "Name='$Svc'"
    W "servicio: $($st.State), $($st.StartMode), $($st.StartName)"
    if ($st.State -ne 'Running') { W 'el servicio no arrancó: mira el Visor de eventos (Aplicación, «Sensores de Vigia»)'; Fin 1 }

    $ws = New-Object -ComObject WScript.Shell
    $l = $ws.CreateShortcut($Lnk); $l.TargetPath = $exe; $l.WorkingDirectory = $App; $l.Description = 'Vigia de pruebas'; $l.Save()
    W 'acceso directo «Vigia Dev» en el menú Inicio'
    Fin 0
} catch { W "ERROR $($_.Exception.Message)"; Fin 1 }
