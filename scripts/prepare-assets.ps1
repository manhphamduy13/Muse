Add-Type -AssemblyName System.Drawing

$projectRoot = Split-Path -Parent $PSScriptRoot
$avatarPath = Join-Path $projectRoot 'avatar.png'
$coverPath = Join-Path $projectRoot 'cover.png'
$publicDir = Join-Path $projectRoot 'public'
$buildDir = Join-Path $projectRoot 'build'

New-Item -ItemType Directory -Force -Path $publicDir, $buildDir | Out-Null
$source = [System.Drawing.Image]::FromFile($avatarPath)
try {
  $cropSize = [Math]::Min([Math]::Min($source.Width, $source.Height), 780)
  $cropX = [Math]::Max(0, [Math]::Round(($source.Width - $cropSize) / 2))
  $cropY = [Math]::Max(0, [Math]::Round(($source.Height - $cropSize) / 2) - 18)
  $output = New-Object System.Drawing.Bitmap 1024, 1024
  try {
    $graphics = [System.Drawing.Graphics]::FromImage($output)
    try {
      $graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
      $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
      $graphics.DrawImage($source, [System.Drawing.Rectangle]::new(0, 0, 1024, 1024), [System.Drawing.Rectangle]::new($cropX, $cropY, $cropSize, $cropSize), [System.Drawing.GraphicsUnit]::Pixel)
    } finally { $graphics.Dispose() }
    $output.Save((Join-Path $publicDir 'avatar.png'), [System.Drawing.Imaging.ImageFormat]::Png)
    $output.Save((Join-Path $buildDir 'muse-icon.png'), [System.Drawing.Imaging.ImageFormat]::Png)
  } finally { $output.Dispose() }
} finally { $source.Dispose() }

Copy-Item -LiteralPath $coverPath -Destination (Join-Path $publicDir 'cover.png') -Force
Write-Output 'Prepared Muse icon/avatar and copied the current root cover.png.'
