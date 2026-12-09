$ErrorActionPreference = 'Stop'
$dotnet = Join-Path $env:USERPROFILE '.dotnet/dotnet.exe'
$toolRoot = Split-Path $PSScriptRoot -Parent
$cli = Join-Path $toolRoot 'Cli/bin/Release/net10.0/bios-ifr.dll'
$tests = Join-Path $PSScriptRoot 'bin/Release/net10.0/Tests.dll'
$runRoot = Join-Path $toolRoot ('results/cli-' + [Guid]::NewGuid().ToString('N'))
& $dotnet $tests --fixture $runRoot
if ($LASTEXITCODE -ne 0) { throw 'Falló la construcción del IFR sintético.' }
$image = Join-Path $runRoot 'imagen.bin'
$setup = Join-Path $runRoot 'setup.bin'
$withoutDump = Join-Path $runRoot 'sin-dump.json'
$withDump = Join-Path $runRoot 'con-dump.json'
$imageHash = (Get-FileHash -LiteralPath $image -Algorithm SHA256).Hash
$setupHash = (Get-FileHash -LiteralPath $setup -Algorithm SHA256).Hash
function Require($Condition, $Message) { if (-not $Condition) { throw $Message } }

& $dotnet $cli $image --json $withoutDump
Require ($LASTEXITCODE -eq 0) 'CLI sin dump: código de salida incorrecto.'
$document = Get-Content -LiteralPath $withoutDump -Raw -Encoding UTF8 | ConvertFrom-Json
Require ($document.statistics.setupQuestions -eq 6) 'CLI sin dump: falta alguna pregunta.'
Require (-not ($document.settings[0].PSObject.Properties.Name -contains 'current')) 'Se inventó current sin dump.'
Require ($document.settings[0].name -eq 'Toggle') 'No se resolvió el nombre HII.'
Write-Output 'OK CLI: extracción sin dump y omisión de current.'

& $dotnet $cli $image --setup $setup --json $withDump
Require ($LASTEXITCODE -eq 0) 'CLI con dump sintético: código de salida incorrecto.'
$document = Get-Content -LiteralPath $withDump -Raw -Encoding UTF8 | ConvertFrom-Json
Require ($document.settings[0].current -eq 1) 'No se leyó el valor del dump sintético.'
Require ($document.settings[0].currentText -eq 'Enabled') 'No se tradujo el valor actual.'
Write-Output 'OK CLI: current y currentText con dump sintético.'

[IO.File]::WriteAllBytes((Join-Path $runRoot 'corto.bin'), [byte[]]@(1))
& $dotnet $cli $image --setup (Join-Path $runRoot 'corto.bin') --json (Join-Path $runRoot 'no-creado.json')
Require ($LASTEXITCODE -eq 1) 'Se aceptó un dump de tamaño incorrecto.'
Require (-not (Test-Path -LiteralPath (Join-Path $runRoot 'no-creado.json'))) 'Se creó una salida para un dump inválido.'
Write-Output 'OK CLI: rechazo de dump truncado.'

& $dotnet $cli $image --json $image
Require ($LASTEXITCODE -eq 1) 'Se aceptó sobrescribir la imagen.'
Write-Output 'OK CLI: protección de la imagen.'
& $dotnet $cli $image --setup $setup --json $setup
Require ($LASTEXITCODE -eq 1) 'Se aceptó sobrescribir el dump.'
Write-Output 'OK CLI: protección del dump.'
& $dotnet $cli $image --json $withDump
Require ($LASTEXITCODE -eq 1) 'Se aceptó sobrescribir un archivo existente.'
Write-Output 'OK CLI: salida existente protegida, incluidos posibles alias de entradas.'

& $dotnet $cli $image --desconocido x --json (Join-Path $runRoot 'argumento.json')
Require ($LASTEXITCODE -eq 1) 'Se aceptó un argumento desconocido.'
Write-Output 'OK CLI: validación de argumentos.'
Require ((Get-FileHash -LiteralPath $image -Algorithm SHA256).Hash -eq $imageHash) 'Cambió la imagen de entrada.'
Require ((Get-FileHash -LiteralPath $setup -Algorithm SHA256).Hash -eq $setupHash) 'Cambió el dump de entrada.'
Write-Output 'CLI: 7 casos correctos; imagen y dump conservan su SHA-256.'
