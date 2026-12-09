# Comprueba de verdad que Vigia enciende y apaga el arranque de una app de la Microsoft Store.
#
#   powershell -ExecutionPolicy Bypass -File tools/startup-store-test.ps1 <ruta a Vigia.exe>
#
# No toca ninguna app instalada: crea una entrada de pega en la misma rama del registro que usa
# Windows, deja que Vigia la encienda y la apague, comprueba los valores que quedan y la borra.
#
# Dos cosas aprendidas a golpes, y por eso el codigo es asi:
#  - Vigia.exe es una app de ventana, no de consola: con "& $exe ..." PowerShell no espera a que
#    termine ni recoge su salida (salia vacia y las comprobaciones fallaban sin motivo real).
#    Hay que usar Start-Process -Wait con la salida redirigida a un archivo.
#  - este archivo se queda en ASCII a proposito: PowerShell 5.1 lee los .ps1 sin BOM como ANSI y
#    los acentos y las comillas angulares salen rotos en pantalla.
$ErrorActionPreference = 'Stop'
$exe = $args[0]
if (-not $exe -or -not (Test-Path -LiteralPath $exe)) { 'FAIL falta la ruta de Vigia.exe'; exit 1 }

$raiz = 'HKCU:\Software\Classes\Local Settings\Software\Microsoft\Windows\CurrentVersion\AppModel\SystemAppData'
$fam  = 'VigiaPrueba.NoExiste_pruebavigia00'
$tar  = 'TareaDePrueba'
$k    = Join-Path (Join-Path $raiz $fam) $tar
$id   = "store:${fam}:${tar}"
$tmp  = Join-Path $env:TEMP 'vigia-store-test.txt'
$ok = 0; $fail = 0
function Check([bool]$cond, [string]$what) {
  if ($cond) { "OK   $what"; $script:ok++ } else { "FAIL $what"; $script:fail++ }
}
function Set-Arranque([string]$entrada, [string]$como) {
  Remove-Item -LiteralPath $tmp -ErrorAction SilentlyContinue
  $p = Start-Process -FilePath $exe -ArgumentList @('--startup-set', $entrada, $como) `
       -Wait -PassThru -NoNewWindow -RedirectStandardOutput $tmp
  $texto = ''
  if (Test-Path -LiteralPath $tmp) { $texto = ((Get-Content -LiteralPath $tmp) -join ' ').Trim() }
  [pscustomobject]@{ rc = $p.ExitCode; texto = $texto }
}

try {
  New-Item -Path $k -Force | Out-Null
  New-ItemProperty -Path $k -Name 'State' -Value 1 -PropertyType DWord -Force | Out-Null

  $r = Set-Arranque $id 'on'
  $p = Get-ItemProperty -Path $k
  Check ($r.rc -eq 0) "encender termina bien (rc $($r.rc), dijo: $($r.texto))"
  Check ($p.State -eq 2) 'al encender queda State=2, que es lo que Windows llama encendida'
  Check ($p.UserEnabledStartupOnce -eq 1) 'al encender queda UserEnabledStartupOnce=1'

  $r = Set-Arranque $id 'off'
  $p = Get-ItemProperty -Path $k
  Check ($r.rc -eq 0) "apagar termina bien (rc $($r.rc), dijo: $($r.texto))"
  Check ($p.State -eq 1) 'al apagar queda State=1, igual que cuando lo apagas desde Windows'
  Check ($p.UserEnabledStartupOnce -eq 0) 'al apagar queda UserEnabledStartupOnce=0'
  # Get-Date -UFormat %s en PowerShell 5.1 da la hora local, no la de Greenwich: con eso esta
  # comprobacion fallaba aunque la fecha guardada estuviera bien. Por eso DateTimeOffset.
  $hoy = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
  Check ([math]::Abs($hoy - $p.LastDisabledTime) -lt 300) "la fecha de apagado es la de ahora (guardada $($p.LastDisabledTime), ahora $hoy)"

  $r = Set-Arranque 'store:NoExiste.NoExiste_zzzz:Nada' 'on'
  Check ($r.rc -ne 0) "una app que no existe no se puede encender (rc $($r.rc), dijo: $($r.texto))"
} finally {
  Remove-Item -Path (Join-Path $raiz $fam) -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $tmp -ErrorAction SilentlyContinue
  Check (-not (Test-Path (Join-Path $raiz $fam))) 'la entrada de pega queda borrada'
}

"Store al inicio: $ok OK, $fail FAIL"
if ($fail -gt 0) { exit 1 }
