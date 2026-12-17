param([switch]$Test)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Push-Location $root
try {
    $tools = Join-Path $root '.build'
    $cli = Join-Path $tools 'node_modules\.bin\tauri.cmd'
    $cliVersion = '2.13.1'
    $package = Join-Path $tools 'node_modules\@tauri-apps\cli\package.json'
    if (!(Test-Path $cli) -or (Get-Content -Raw $package | ConvertFrom-Json).version -ne $cliVersion) {
        npm.cmd install --prefix $tools --no-audit --no-fund --save-exact "@tauri-apps/cli@$cliVersion"
        if ($LASTEXITCODE) { throw 'Tauri CLI installation failed' }
    }

    $frontend = Join-Path $root 'src-tauri\frontend'
    New-Item -ItemType Directory -Force -Path $frontend | Out-Null
    $assets = @('index.html','model.js','views.js','editor.js','wires.js','exports.js','drafts.js','shared-devices.js','kos-face.js','step.js','occt-local.js','STEP-LICENSE.txt')
    foreach ($item in Get-ChildItem -LiteralPath $frontend -Force) {
        if ($item.PSIsContainer -or $item.Name -notin $assets) {
            throw "Unexpected file in frontend directory: $($item.FullName)"
        }
    }
    Copy-Item -LiteralPath $assets -Destination $frontend -Force
    if ($Test) {
        node --test
        if ($LASTEXITCODE) { throw 'Editor tests failed' }
        cargo test --manifest-path src-tauri\Cargo.toml --locked --release --features custom-protocol
        if ($LASTEXITCODE) { throw 'Rust tests failed' }
    }
    & $cli build --bundles nsis -- --locked
    if ($LASTEXITCODE) { throw 'Tauri build failed' }
    $version = (Get-Content -Raw src-tauri\tauri.conf.json | ConvertFrom-Json).version
    $release = Join-Path $root 'src-tauri\target\release'
    $output = Join-Path $root "dist\$version"
    New-Item -ItemType Directory -Force -Path $output | Out-Null
    Copy-Item -LiteralPath "$release\SchemArt.exe" -Destination $output -Force
    Copy-Item -LiteralPath "$release\bundle\nsis\SchemArt_$($version)_x64-setup.exe" -Destination $output -Force
    Get-ChildItem "$output\SchemArt.exe","$output\SchemArt_$($version)_x64-setup.exe"
} finally {
    Pop-Location
}
