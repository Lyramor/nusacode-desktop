# Installs the NusaCode Desktop app on Windows from the latest GitHub Release.
#
#   irm https://raw.githubusercontent.com/Lyramor/nusacode-desktop/main/install.ps1 | iex
#
# Environment:
#   NUSACODE_VERSION   install this version instead of the latest, e.g. 0.1.19
#   GITHUB_TOKEN       optional, only to get past GitHub's anonymous API rate limit
#
# Runs the NSIS installer silently. It installs for the current user, so there is
# no admin prompt, and adds NusaCode to the Start menu.
#
# Everything sits in one script block so `iex` leaves no functions or variables
# behind in your session, and failures print a message and return instead of
# calling exit, which would close your PowerShell window.

& {
  Set-StrictMode -Version 2.0
  $ErrorActionPreference = 'Stop'
  # The progress bar makes Invoke-WebRequest many times slower on PowerShell 5.1.
  $ProgressPreference = 'SilentlyContinue'

  $repo = 'Lyramor/nusacode-desktop'
  $apiUrl = "https://api.github.com/repos/$repo/releases"
  $releasesPage = "https://github.com/$repo/releases"

  function Write-Step([string]$Message) {
    Write-Host $Message
  }

  # Returns x64 or arm64, the names the release assets use.
  function Get-NusaCodeArch {
    $arch = $null
    # OSArchitecture sees through x64 emulation on Windows on Arm; the env vars do not.
    try {
      $arch = [string][System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture
    } catch {
      $arch = $null
    }
    if (-not $arch) {
      # A 32-bit PowerShell on 64-bit Windows reports the real CPU here.
      $arch = $env:PROCESSOR_ARCHITEW6432
      if (-not $arch) { $arch = $env:PROCESSOR_ARCHITECTURE }
    }
    switch -Regex ($arch) {
      '^(x64|amd64)$' { return 'x64' }
      '^arm64$' { return 'arm64' }
    }
    throw "Unsupported CPU architecture '$arch'. Builds exist for x64 and arm64 only."
  }

  function Get-AssetName([string]$Url) {
    return $Url.Substring($Url.LastIndexOf('/') + 1)
  }

  # Matches on the suffix only, since asset names change between releases.
  function Select-NusaCodeAsset($Release, [string]$Arch) {
    $suffix = "-$Arch.exe"
    foreach ($asset in @($Release.assets)) {
      $url = [string]$asset.browser_download_url
      if ((Get-AssetName $url).EndsWith($suffix, [System.StringComparison]::OrdinalIgnoreCase)) {
        return $url
      }
    }
    return $null
  }

  function Select-NusaCodeChecksums($Release) {
    foreach ($asset in @($Release.assets)) {
      $url = [string]$asset.browser_download_url
      if ((Get-AssetName $url) -eq 'SHA256SUMS') { return $url }
    }
    return $null
  }

  # Finds <name> in sha256sum output and returns its hash, or $null.
  function Get-ExpectedHash([string[]]$Lines, [string]$Name) {
    foreach ($line in $Lines) {
      $parts = $line.Trim() -split '\s+', 2
      # sha256sum marks binary-mode entries with a leading '*'.
      if ($parts.Count -eq 2 -and $parts[1].TrimStart('*') -eq $Name) {
        return $parts[0]
      }
    }
    return $null
  }

  function Get-NusaCodeRelease {
    if ($env:NUSACODE_VERSION) {
      $version = $env:NUSACODE_VERSION.TrimStart('v')
      $url = "$apiUrl/tags/v$version"
    } else {
      $version = $null
      $url = "$apiUrl/latest"
    }
    $headers = @{ 'Accept' = 'application/vnd.github+json'; 'User-Agent' = 'nusacode-desktop-installer' }
    if ($env:GITHUB_TOKEN) { $headers['Authorization'] = "Bearer $env:GITHUB_TOKEN" }

    try {
      return Invoke-RestMethod -Uri $url -Headers $headers -UseBasicParsing
    } catch {
      $status = 0
      # PowerShell 5.1 and 7 throw different exception types; both carry Response.
      $response = $_.Exception.PSObject.Properties['Response']
      if ($response -and $response.Value) { $status = [int]$response.Value.StatusCode }
      if ($status -eq 404) {
        if ($version) { throw "Release v$version was not found. See $releasesPage for available versions." }
        throw "No published release of NusaCode Desktop was found yet. See $releasesPage"
      }
      if ($status -eq 403 -or $status -eq 429) {
        throw "GitHub refused the request (HTTP $status), most likely its rate limit. Wait a while, or set GITHUB_TOKEN, and try again."
      }
      if ($status -gt 0) { throw "GitHub answered with HTTP $status while looking up the release." }
      throw "Could not reach GitHub. Check your internet connection and try again. ($($_.Exception.Message))"
    }
  }

  function Install-NusaCode {
    if ([System.Environment]::OSVersion.Platform -ne [System.PlatformID]::Win32NT) {
      throw "This installer is for Windows. On macOS or Linux, run: curl -fsSL https://raw.githubusercontent.com/$repo/main/install.sh | sh"
    }
    # PowerShell 5.1 still defaults to TLS 1.0, which GitHub rejects.
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

    $arch = Get-NusaCodeArch

    # Replacing a running app can fail halfway, so ask instead of closing it.
    if (Get-Process -Name 'NusaCode' -ErrorAction SilentlyContinue) {
      throw 'NusaCode is running. Quit it first, then run this installer again.'
    }

    Write-Step 'Looking up the NusaCode Desktop release...'
    $release = Get-NusaCodeRelease
    $tag = [string]$release.tag_name
    $version = $tag.TrimStart('v')

    $assetUrl = Select-NusaCodeAsset $release $arch
    if (-not $assetUrl) { throw "Release $tag has no Windows download for $arch. See $releasesPage" }
    $sumsUrl = Select-NusaCodeChecksums $release
    $name = Get-AssetName $assetUrl

    $tempDir = Join-Path $env:TEMP ('nusacode-install-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $tempDir -Force | Out-Null
    try {
      $exe = Join-Path $tempDir $name
      Write-Step "Downloading $name..."
      Invoke-WebRequest -Uri $assetUrl -OutFile $exe -UseBasicParsing

      if ($sumsUrl) {
        $sumsFile = Join-Path $tempDir 'SHA256SUMS'
        Invoke-WebRequest -Uri $sumsUrl -OutFile $sumsFile -UseBasicParsing
        $expected = Get-ExpectedHash (Get-Content -LiteralPath $sumsFile) $name
        if ($expected) {
          $actual = (Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash
          if ($actual -ine $expected) {
            throw "Checksum mismatch for $name (expected $expected, got $actual). Nothing was installed."
          }
          Write-Step 'Checksum verified.'
        } else {
          Write-Warning "$name is not listed in SHA256SUMS, so the download could not be verified."
        }
      } else {
        Write-Warning 'This release has no SHA256SUMS file, so the download could not be verified.'
      }

      Write-Step 'Installing...'
      $process = Start-Process -FilePath $exe -ArgumentList '/S' -Wait -PassThru
      if ($process.ExitCode -ne 0) {
        throw "The installer exited with code $($process.ExitCode)."
      }
    } finally {
      Remove-Item -LiteralPath $tempDir -Recurse -Force -ErrorAction SilentlyContinue
    }

    Write-Host ''
    Write-Host "NusaCode $version is installed. Open it from the Start menu."
  }

  try {
    Install-NusaCode
  } catch {
    if ($env:NO_COLOR) {
      Write-Host "Error: $($_.Exception.Message)"
    } else {
      Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
    }
  }
}
