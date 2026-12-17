param(
  [switch]$SkipVersionBump
)

$ErrorActionPreference = 'Stop'

$projectRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$tauriCli = Join-Path $projectRoot 'node_modules\@tauri-apps\cli\tauri.js'
$appVersion = (Get-Content -LiteralPath (Join-Path $projectRoot 'package.json') -Raw | ConvertFrom-Json).version
$env:PATH = 'C:\msys64\ucrt64\bin;' + $env:USERPROFILE + '\.cargo\bin;' + $env:PATH
$env:CARGO_BUILD_JOBS = '1'

if (-not $SkipVersionBump) {
  Write-Host '>>> Automatically bumping desktop release version...'
  & node (Join-Path $projectRoot 'scripts\bump-version.mjs')
  if ($LASTEXITCODE -ne 0) { throw "Version bump failed with exit code $LASTEXITCODE." }
  $appVersion = (Get-Content -LiteralPath (Join-Path $projectRoot 'package.json') -Raw | ConvertFrom-Json).version
} else {
  Write-Host ">>> Retrying desktop build with existing version $appVersion..."
}

Write-Host '>>> Building Svelte frontend...'
Push-Location $projectRoot
try {
  & npm.cmd run build
  if ($LASTEXITCODE -ne 0) { throw "Frontend build failed with exit code $LASTEXITCODE." }
} finally {
  Pop-Location
}

$buildRoot = $projectRoot
$isGnuToolchain = (& rustc -vV) -match 'windows-gnu'
$requiresSafePath = $isGnuToolchain -and $projectRoot.Contains('&')

if ($requiresSafePath) {
  # GNU windres cannot reliably preprocess resource paths containing '&'.
  # Stage only the build inputs in a stable temporary path and copy artifacts back.
  $tempBase = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath())
  $buildRoot = [System.IO.Path]::GetFullPath((Join-Path $tempBase 'muse-tauri-build'))
  if (-not $buildRoot.StartsWith($tempBase, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Refusing to prepare an unsafe staging path: $buildRoot"
  }
  $stageTauri = Join-Path $buildRoot 'src-tauri'
  New-Item -ItemType Directory -Path $stageTauri -Force | Out-Null
  foreach ($staleInput in @(
    (Join-Path $buildRoot 'dist'),
    (Join-Path $stageTauri 'src'),
    (Join-Path $stageTauri 'icons')
  )) {
    if (Test-Path -LiteralPath $staleInput) {
      Remove-Item -LiteralPath $staleInput -Recurse -Force
    }
  }
  Copy-Item -LiteralPath (Join-Path $projectRoot 'dist') -Destination (Join-Path $buildRoot 'dist') -Recurse
  foreach ($file in @('Cargo.toml', 'Cargo.lock', 'build.rs', 'tauri.conf.json')) {
    Copy-Item -LiteralPath (Join-Path $projectRoot "src-tauri\$file") -Destination $stageTauri
  }
  foreach ($directory in @('src', 'icons')) {
    Copy-Item -LiteralPath (Join-Path $projectRoot "src-tauri\$directory") -Destination $stageTauri -Recurse
  }

  $stageConfigPath = Join-Path $stageTauri 'tauri.conf.json'
  $stageConfig = Get-Content -LiteralPath $stageConfigPath -Raw | ConvertFrom-Json
  $stageConfig.build.PSObject.Properties.Remove('beforeBuildCommand')
  $stageConfigJson = $stageConfig | ConvertTo-Json -Depth 20
  [System.IO.File]::WriteAllText(
    $stageConfigPath,
    $stageConfigJson,
    (New-Object System.Text.UTF8Encoding($false))
  )
  Write-Host ">>> GNU toolchain path workaround: building from $buildRoot"
}

Write-Host '>>> Building Tauri desktop application...'
Push-Location $buildRoot
try {
  # NSIS is the canonical Windows installer. Building only this target avoids
  # loading the WiX/MSI toolchain and saves substantial build time and memory.
  $tauriArgs = @($tauriCli, 'build', '--bundles', 'nsis')
  & node @tauriArgs
  if ($LASTEXITCODE -ne 0) { throw "Tauri build failed with exit code $LASTEXITCODE." }
} finally {
  Pop-Location
}

if ($requiresSafePath) {
  $stageRelease = Join-Path $buildRoot 'src-tauri\target\release'
  $destinationRelease = Join-Path $projectRoot 'src-tauri\target\release'
  $artifactRelease = Join-Path $projectRoot 'release'
  New-Item -ItemType Directory -Path $destinationRelease -Force | Out-Null
  New-Item -ItemType Directory -Path $artifactRelease -Force | Out-Null
  if (Test-Path -LiteralPath (Join-Path $stageRelease 'bundle')) {
    Copy-Item -LiteralPath (Join-Path $stageRelease 'bundle') -Destination $destinationRelease -Recurse -Force
  }
  $portableSource = Join-Path $stageRelease 'muse.exe'
  $webViewLoaderSource = Join-Path $stageRelease 'WebView2Loader.dll'
  $setupCandidates = @(
    (Join-Path $stageRelease "bundle\nsis\Muse_${appVersion}_x64-setup.exe"),
    (Join-Path $stageRelease "bundle\nsis\Muse Notion_${appVersion}_x64-setup.exe")
  )
  $portableDirectory = Join-Path $artifactRelease "Muse-$appVersion-Portable"

  if (Test-Path -LiteralPath $portableSource) {
    New-Item -ItemType Directory -Path $portableDirectory -Force | Out-Null
    Copy-Item -LiteralPath $portableSource -Destination (Join-Path $portableDirectory "Muse-$appVersion-Portable.exe") -Force
    foreach ($portableDestination in @(
      (Join-Path $destinationRelease 'muse.exe')
    )) {
      try {
        Copy-Item -LiteralPath $portableSource -Destination $portableDestination -Force
      } catch [System.IO.IOException] {
        Write-Warning "Could not replace the running portable executable: $portableDestination"
      }
    }
  }
  if (Test-Path -LiteralPath $webViewLoaderSource) {
    Copy-Item -LiteralPath $webViewLoaderSource -Destination (Join-Path $portableDirectory 'WebView2Loader.dll') -Force
    foreach ($loaderDestination in @(
      (Join-Path $destinationRelease 'WebView2Loader.dll')
    )) {
      try {
        Copy-Item -LiteralPath $webViewLoaderSource -Destination $loaderDestination -Force
      } catch [System.IO.IOException] {
        Write-Warning "Could not replace the WebView2 loader currently in use: $loaderDestination"
      }
    }
  }
  foreach ($setupCandidate in $setupCandidates) {
    if (Test-Path -LiteralPath $setupCandidate) {
      Copy-Item -LiteralPath $setupCandidate -Destination (Join-Path $artifactRelease "Muse-$appVersion-Setup.exe") -Force
      break
    }
  }
}

if (-not $requiresSafePath) {
  $stageRelease = Join-Path $projectRoot 'src-tauri\target\release'
  $artifactRelease = Join-Path $projectRoot 'release'
  New-Item -ItemType Directory -Path $artifactRelease -Force | Out-Null
  $portableSource = Join-Path $stageRelease 'muse.exe'
  $webViewLoaderSource = Join-Path $stageRelease 'WebView2Loader.dll'
  $setupCandidates = @(
    (Join-Path $stageRelease "bundle\nsis\Muse_${appVersion}_x64-setup.exe"),
    (Join-Path $stageRelease "bundle\nsis\Muse Notion_${appVersion}_x64-setup.exe"),
    (Join-Path $stageRelease "bundle\msi\Muse_${appVersion}_x64_en-US.msi"),
    (Join-Path $stageRelease "bundle\msi\Muse Notion_${appVersion}_x64_en-US.msi")
  )
  $portableDirectory = Join-Path $artifactRelease "Muse-$appVersion-Portable"

  if (Test-Path -LiteralPath $portableSource) {
    New-Item -ItemType Directory -Path $portableDirectory -Force | Out-Null
    Copy-Item -LiteralPath $portableSource -Destination (Join-Path $portableDirectory "Muse-$appVersion-Portable.exe") -Force
  }
  if (Test-Path -LiteralPath $webViewLoaderSource) {
    Copy-Item -LiteralPath $webViewLoaderSource -Destination (Join-Path $portableDirectory 'WebView2Loader.dll') -Force
  }
  foreach ($setupCandidate in $setupCandidates) {
    if (Test-Path -LiteralPath $setupCandidate) {
      Copy-Item -LiteralPath $setupCandidate -Destination (Join-Path $artifactRelease "Muse-$appVersion-Setup.exe") -Force
      break
    }
  }
}

# Package the portable directory into one distributable file so each release
# always contains exactly Setup.exe and Portable.zip.
$portableDirectory = Join-Path $artifactRelease "Muse-$appVersion-Portable"
$portableZip = Join-Path $artifactRelease "Muse-$appVersion-Portable.zip"
if (Test-Path -LiteralPath $portableDirectory) {
  if (Test-Path -LiteralPath $portableZip) { Remove-Item -LiteralPath $portableZip -Force }
  Compress-Archive -Path (Join-Path $portableDirectory '*') -DestinationPath $portableZip -CompressionLevel Optimal
  Remove-Item -LiteralPath $portableDirectory -Recurse -Force
}

# A successful build leaves one canonical release only. The stable Tauri
# identifier makes the NSIS setup replace/upgrade an older installed version.
$artifactRelease = [System.IO.Path]::GetFullPath((Join-Path $projectRoot 'release'))
if (-not $artifactRelease.StartsWith($projectRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw "Refusing to clean an unsafe release path: $artifactRelease"
}
$keepArtifacts = @(
  "Muse-$appVersion-Setup.exe",
  "Muse-$appVersion-Portable.zip"
)
Get-ChildItem -LiteralPath $artifactRelease -Force | Where-Object {
  ($_.Name -like 'Muse-*' -or $_.Name -like 'Muse Notion_*' -or $_.Name -eq 'WebView2Loader.dll') -and $_.Name -notin $keepArtifacts
} | ForEach-Object {
  try {
    Remove-Item -LiteralPath $_.FullName -Recurse -Force
  } catch [System.UnauthorizedAccessException], [System.IO.IOException] {
    Write-Warning "Could not remove the older artifact because it is currently in use: $($_.FullName)"
  }
}

Write-Host '>>> Tauri build completed successfully.'
