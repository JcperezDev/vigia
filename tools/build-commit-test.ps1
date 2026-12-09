param(
    [Parameter(Mandatory=$true)][string]$Binary,
    [string]$ExpectedCommit = (git rev-parse HEAD)
)
$ErrorActionPreference = 'Stop'
$version = (Get-Item -LiteralPath $Binary).VersionInfo.ProductVersion
if ($version -notlike ('*+' + $ExpectedCommit)) {
    Write-Output "FAIL revision compilada: esperada $ExpectedCommit; encontrada $version"
    exit 1
}
Write-Output "OK revision compilada: $version"
