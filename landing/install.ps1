# Vigia: instalar con un comando / install with one command
#
#   powershell -c "irm https://vigiaos.vercel.app/install.ps1 | iex"
#
# Que hace / what it does:
#   1. Baja Vigia-Setup.exe y vigia-manifest.json de la ultima version publicada en
#      https://github.com/JcperezDev/vigia/releases/latest
#   2. Comprueba que el instalador pesa y tiene la huella SHA-256 que dice ese manifiesto.
#   3. Abre el instalador. Es el mismo archivo del boton de descarga de la web: pide permiso de
#      administrador al instalar y comprueba la firma del paquete antes de ponerlo.
# No cambia ninguna proteccion de Windows. Vale en cualquier terminal (PowerShell o cmd) y no hace
# falta abrirla como administrador: el instalador pide el permiso al abrirse.
# Solo ASCII, para que cualquier PowerShell lo lea igual.
& {
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue'
    $es = (Get-UICulture).Name -like 'es*'
    function Say($a, $b) { if ($es) { Write-Host $a } else { Write-Host $b } }

    $base = 'https://github.com/JcperezDev/vigia/releases/latest/download'

    $dir = Join-Path $env:TEMP ('Vigia-Setup-' + [guid]::NewGuid().ToString('N'))
    $exe = Join-Path $dir 'Vigia-Setup.exe'
    $man = Join-Path $dir 'vigia-manifest.json'
    try {
        # Windows 10 antiguo no usa TLS 1.2 por defecto y GitHub lo exige
        try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072 } catch { }

        $sac = Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\CI\Policy' -Name VerifiedAndReputablePolicyState -ErrorAction SilentlyContinue
        if ($sac -and $sac.VerifiedAndReputablePolicyState -eq 1) {
            Say 'Aviso: este PC tiene encendido el Control inteligente de aplicaciones. Vigia no lleva firma de editor y Windows puede bloquear el instalador.' `
                'Note: Smart App Control is on in this PC. Vigia has no publisher signature and Windows may block the installer.'
        }

        Say 'Bajando el instalador de Vigia desde GitHub...' 'Downloading the Vigia installer from GitHub...'
        New-Item -ItemType Directory -Path $dir | Out-Null
        Invoke-WebRequest -UseBasicParsing -Uri "$base/vigia-manifest.json" -OutFile $man
        Invoke-WebRequest -UseBasicParsing -Uri "$base/Vigia-Setup.exe" -OutFile $exe

        $m = Get-Content -Raw -LiteralPath $man | ConvertFrom-Json
        $want = "$($m.puente.sha256)".ToUpperInvariant()
        $got = (Get-FileHash -Algorithm SHA256 -LiteralPath $exe).Hash.ToUpperInvariant()
        $size = (Get-Item -LiteralPath $exe).Length
        if ($want.Length -ne 64 -or $got -ne $want -or $size -ne $m.puente.size) {
            Remove-Item -Recurse -Force -LiteralPath $dir
            Say 'El archivo bajado no es el publicado: se borra y no se abre nada.' 'The downloaded file is not the published one: it was deleted and nothing was opened.'
            Say "  publicada: $want" "  published:  $want"
            Say "  bajada:    $got ($size bytes)" "  downloaded: $got ($size bytes)"
            return
        }
        Say "Huella comprobada (SHA-256): $got" "Fingerprint checked (SHA-256): $got"

        Start-Process -FilePath $exe
        Say "Se abre el instalador de Vigia $($m.version)." "Opening the Vigia $($m.version) installer."
    }
    catch {
        if (Test-Path -LiteralPath $dir) { Remove-Item -Recurse -Force -LiteralPath $dir -ErrorAction SilentlyContinue }
        Say "No se pudo instalar: $($_.Exception.Message)" "Could not install: $($_.Exception.Message)"
        Say 'Prueba otra vez o descarga el instalador desde https://vigiaos.vercel.app' 'Try again or download the installer from https://vigiaos.vercel.app'
    }
}
