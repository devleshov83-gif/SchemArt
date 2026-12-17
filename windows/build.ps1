$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$output = Join-Path $root 'dist\SchemArt'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe'
New-Item -ItemType Directory -Force -Path $output | Out-Null
$exe = Join-Path $output 'SchemArt.exe'
& $compiler /nologo /codepage:65001 /target:winexe /optimize+ "/out:$exe" (Join-Path $PSScriptRoot 'Launcher.cs')
if ($LASTEXITCODE -ne 0) { throw 'SchemArt compilation failed' }

$files = @($exe)
foreach ($name in 'index.html','model.js','views.js','editor.js','wires.js','exports.js','drafts.js','shared-devices.js','kos-face.js','step.js','occt-local.js','STEP-LICENSE.txt','examples\start.schemart.json') {
    $files += (Copy-Item -LiteralPath (Join-Path $root $name) -Destination $output -PassThru).FullName
}
$archive = Join-Path $root 'dist\SchemArt-Windows.zip'
Compress-Archive -LiteralPath $files -DestinationPath $archive -Force
Write-Output $archive
