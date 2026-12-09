# Comprueba de verdad que Vigia borra una tarea del Programador que apunta a un programa que ya
# no existe, y que la copia de seguridad la devuelve entera.
#
#   powershell -ExecutionPolicy Bypass -File tools/startup-task-test.ps1 <ruta a Vigia.exe>
#
# No toca ninguna tarea de verdad: crea una de pega que apunta a un exe inventado, la borra con
# Vigia, comprueba que ya no esta, la restaura desde la copia y la vuelve a borrar al final.
# Las copias van a una carpeta temporal (VIGIA_DATA) para no mezclarse con las del usuario.
# El archivo se queda en ASCII a proposito: PowerShell 5.1 lee los .ps1 sin BOM como ANSI.
$ErrorActionPreference = 'Stop'
$exe = $args[0]
if (-not $exe -or -not (Test-Path -LiteralPath $exe)) { 'FAIL falta la ruta de Vigia.exe'; exit 1 }

$nombre = 'VigiaPruebaHuerfana'
$ruta   = "\$nombre"
$id     = "task:$ruta"
$falso  = 'C:\NoExisteEsteProgramaDeVigia\nada.exe'
$datos  = Join-Path $env:TEMP ('vigia-task-test-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
$tmp    = Join-Path $env:TEMP 'vigia-task-test.txt'
$env:VIGIA_DATA = $datos
New-Item -ItemType Directory -Path $datos -Force | Out-Null
$ok = 0; $fail = 0
function Check([bool]$cond, [string]$what) {
  if ($cond) { "OK   $what"; $script:ok++ } else { "FAIL $what"; $script:fail++ }
}
function Vigia([string[]]$argumentos) {
  Remove-Item -LiteralPath $tmp -ErrorAction SilentlyContinue
  $p = Start-Process -FilePath $exe -ArgumentList $argumentos -Wait -PassThru -NoNewWindow -RedirectStandardOutput $tmp
  $texto = ''
  if (Test-Path -LiteralPath $tmp) { $texto = ((Get-Content -LiteralPath $tmp) -join ' ').Trim() }
  [pscustomobject]@{ rc = $p.ExitCode; texto = $texto }
}
function Existe { [bool](Get-ScheduledTask -TaskName $nombre -TaskPath '\' -ErrorAction SilentlyContinue) }
function Copias { @(Get-ChildItem -LiteralPath (Join-Path $datos 'copias') -Filter '*.json' -ErrorAction SilentlyContinue) }

try {
  if (Existe) { Unregister-ScheduledTask -TaskName $nombre -Confirm:$false }
  $accion  = New-ScheduledTaskAction -Execute $falso -Argument '--start-minimized'
  $disparo = New-ScheduledTaskTrigger -AtLogOn
  Register-ScheduledTask -TaskName $nombre -Action $accion -Trigger $disparo -Description 'Tarea de pega de Vigia' | Out-Null
  Check (Existe) 'la tarea de pega queda creada'

  $lista = Join-Path $datos 'lista.json'
  Vigia @('--startup', $lista) | Out-Null
  $j = Get-Content -LiteralPath $lista -Raw | ConvertFrom-Json
  $mia = $j.startup | Where-Object { $_.id -eq $id }
  Check ($null -ne $mia) 'Vigia la ve en la lista de lo que arranca con Windows'
  Check ($mia.missing -eq $true) 'Vigia se da cuenta de que su programa ya no existe'

  $antes = (Copias).Count
  $r = Vigia @('--startup-remove', $id)
  Check ($r.rc -eq 0) "borrar la tarea termina bien (rc $($r.rc), dijo: $($r.texto))"
  Check (-not (Existe)) 'la tarea ya no esta en el Programador de tareas'
  Check ((Copias).Count -gt $antes) "quedo una copia de seguridad nueva ($antes -> $((Copias).Count))"

  $copia = Copias | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  $c = Get-Content -LiteralPath $copia.FullName -Raw | ConvertFrom-Json
  $item = $c.items | Where-Object { $_.t -eq 'taskxml' }
  Check ($null -ne $item) 'la copia guarda la tarea entera en XML'
  Check ($item.xml -like '*NoExisteEsteProgramaDeVigia*') 'el XML guardado trae el programa al que apuntaba'

  $r = Vigia @('--backup-restore', $copia.BaseName)
  Check (Existe) "la copia devuelve la tarea al Programador (rc $($r.rc), dijo: $($r.texto))"
  if (Existe) {
    $t = Get-ScheduledTask -TaskName $nombre -TaskPath '\'
    Check ($t.Actions[0].Execute -eq $falso) 'la tarea vuelve apuntando a lo mismo que antes'
  }
} finally {
  if (Existe) { Unregister-ScheduledTask -TaskName $nombre -Confirm:$false }
  Remove-Item -LiteralPath $tmp -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $datos -Recurse -Force -ErrorAction SilentlyContinue
  Check (-not (Existe)) 'la tarea de pega queda borrada al final'
}

"Tareas huerfanas: $ok OK, $fail FAIL"
if ($fail -gt 0) { exit 1 }
