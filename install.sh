#!/bin/sh
# Installs the NusaCode Desktop app on macOS or Linux from the latest GitHub Release.
#
#   curl -fsSL https://raw.githubusercontent.com/Lyramor/nusacode-desktop/main/install.sh | sh
#
# Environment:
#   NUSACODE_VERSION   install this version instead of the latest, e.g. 0.1.19
#   GITHUB_TOKEN       optional, only to get past GitHub's anonymous API rate limit
#
# macOS: copies NusaCode.app into /Applications (or ~/Applications).
# Linux: puts the AppImage in ~/.local/share/nusacode-desktop, links it as
# ~/.local/bin/nusacode-desktop and adds a menu entry. No sudo on either.
#
# Everything lives in functions and runs from the last line, so a download cut
# off halfway through never executes half a script.
set -eu

REPO="Lyramor/nusacode-desktop"
API_URL="https://api.github.com/repos/$REPO/releases"
RELEASES_PAGE="https://github.com/$REPO/releases"

tmp_dir=""
mount_point=""

say() {
  printf '%s\n' "$*" >&2
}

die() {
  printf 'Error: %s\n' "$*" >&2
  exit 1
}

cleanup() {
  if [ -n "$mount_point" ]; then
    hdiutil detach "$mount_point" -quiet >/dev/null 2>&1 ||
      hdiutil detach "$mount_point" -force -quiet >/dev/null 2>&1 || true
  fi
  if [ -n "$tmp_dir" ]; then
    rm -rf "$tmp_dir"
  fi
}

need() {
  command -v "$1" >/dev/null 2>&1 || die "this installer needs '$1', which was not found."
}

# Prints "<os> <arch>" using the names the release assets use.
detect_platform() {
  os=$(uname -s)
  arch=$(uname -m)
  case "$os" in
    Darwin) os=macos ;;
    Linux) os=linux ;;
    *) die "unsupported OS '$os'. On Windows, use install.ps1 instead. Other downloads: $RELEASES_PAGE" ;;
  esac
  case "$arch" in
    x86_64 | amd64) arch=x64 ;;
    arm64 | aarch64) arch=arm64 ;;
    *) die "unsupported CPU architecture '$arch'. Builds exist for x64 and arm64 only." ;;
  esac
  # A shell running under Rosetta reports x86_64 on Apple Silicon; the native build runs better.
  if [ "$os" = macos ] && [ "$arch" = x64 ] &&
    [ "$(sysctl -n sysctl.proc_translated 2>/dev/null || true)" = 1 ]; then
    arch=arm64
  fi
  printf '%s %s\n' "$os" "$arch"
}

# Writes the release JSON to $1. Uses the GitHub API so the asset names can vary
# between releases without breaking this script.
fetch_release() {
  if [ -n "${NUSACODE_VERSION:-}" ]; then
    url="$API_URL/tags/v${NUSACODE_VERSION#v}"
  else
    url="$API_URL/latest"
  fi
  if [ -n "${GITHUB_TOKEN:-}" ]; then
    set -- "$1" -H "Authorization: Bearer $GITHUB_TOKEN"
  else
    set -- "$1"
  fi
  out=$1
  shift
  status=$(curl -sSL --proto '=https' --tlsv1.2 -H 'Accept: application/vnd.github+json' \
    "$@" -o "$out" -w '%{http_code}' "$url") ||
    die "could not reach GitHub. Check your internet connection and try again."
  case "$status" in
    200) ;;
    404)
      if [ -n "${NUSACODE_VERSION:-}" ]; then
        die "release v${NUSACODE_VERSION#v} was not found. See $RELEASES_PAGE for available versions."
      fi
      die "no published release of NusaCode Desktop was found yet. See $RELEASES_PAGE"
      ;;
    403 | 429)
      die "GitHub refused the request (HTTP $status), most likely its rate limit. Wait a while, or set GITHUB_TOKEN, and try again."
      ;;
    *) die "GitHub answered with HTTP $status while looking up the release." ;;
  esac
}

# Reads release JSON on stdin and prints every asset download URL, one per line.
# grep/sed instead of jq because jq is not installed by default.
asset_urls() {
  grep -o '"browser_download_url"[[:space:]]*:[[:space:]]*"[^"]*"' |
    sed 's/.*"\(https:[^"]*\)"$/\1/'
}

release_tag() {
  grep -o '"tag_name"[[:space:]]*:[[:space:]]*"[^"]*"' | head -n 1 |
    sed 's/.*"\([^"]*\)"$/\1/'
}

# Reads asset URLs on stdin and prints the one for <os> <arch>. Matches on the
# suffix only, since the version is in some file names and not in others.
pick_asset() {
  while IFS= read -r asset_url; do
    name=${asset_url##*/}
    case "$1:$2:$name" in
      macos:arm64:*-arm64.dmg | macos:x64:*-x64.dmg | \
        linux:x64:*-x86_64.AppImage | linux:x64:*-x64.AppImage | \
        linux:arm64:*-arm64.AppImage | linux:arm64:*-aarch64.AppImage)
        printf '%s\n' "$asset_url"
        return 0
        ;;
    esac
  done
  return 1
}

pick_checksums() {
  grep '/SHA256SUMS$' | head -n 1
}

download() {
  if [ -t 2 ]; then
    curl -fL --proto '=https' --tlsv1.2 --progress-bar -o "$2" "$1" ||
      die "download failed: $1"
  else
    curl -fsSL --proto '=https' --tlsv1.2 -o "$2" "$1" || die "download failed: $1"
  fi
}

sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | cut -d ' ' -f 1
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | cut -d ' ' -f 1
  else
    return 1
  fi
}

# verify_checksum <file> <asset name> <SHA256SUMS url or empty>
verify_checksum() {
  if [ -z "$3" ]; then
    say "Warning: this release has no SHA256SUMS file, so the download could not be verified."
    return 0
  fi
  download "$3" "$tmp_dir/SHA256SUMS"
  # sha256sum marks binary-mode entries with a leading '*'.
  expected=$(awk -v n="$2" '$2 == n || $2 == "*" n { print $1; exit }' "$tmp_dir/SHA256SUMS")
  if [ -z "$expected" ]; then
    say "Warning: $2 is not listed in SHA256SUMS, so the download could not be verified."
    return 0
  fi
  actual=$(sha256_of "$1") || {
    say "Warning: neither sha256sum nor shasum is available, so the download could not be verified."
    return 0
  }
  [ "$actual" = "$expected" ] ||
    die "checksum mismatch for $2 (expected $expected, got $actual). Nothing was installed."
  say "Checksum verified."
}

macos_app_dir() {
  if [ -w /Applications ]; then
    printf '%s\n' /Applications
  else
    printf '%s\n' "$HOME/Applications"
  fi
}

# Runs before the download, so nobody waits for a DMG only to be told to quit the app.
preflight_macos() {
  need hdiutil
  need ditto
  # Copying over a running app leaves it half replaced, so ask instead of killing it.
  if pgrep -x NusaCode >/dev/null 2>&1; then
    die "NusaCode is running. Quit it first (Cmd+Q), then run this installer again."
  fi
}

install_macos() {
  mount_point="$tmp_dir/mnt"
  mkdir -p "$mount_point"
  say "Opening the disk image..."
  hdiutil attach -nobrowse -readonly -noautoopen -quiet -mountpoint "$mount_point" "$1" ||
    {
      mount_point=""
      die "could not open the disk image."
    }

  src_app=""
  for candidate in "$mount_point"/*.app; do
    if [ -d "$candidate" ]; then
      src_app=$candidate
      break
    fi
  done
  [ -n "$src_app" ] || die "no app was found inside the disk image."
  app_name=${src_app##*/}

  dest_dir=$(macos_app_dir)
  mkdir -p "$dest_dir"
  dest_app="$dest_dir/$app_name"
  staging="$dest_dir/.$app_name.installing"
  say "Copying $app_name to $dest_dir..."
  rm -rf "$staging"
  # Copy beside the old app first, so a failed copy leaves the old one working.
  ditto "$src_app" "$staging" || {
    rm -rf "$staging"
    die "could not copy the app to $dest_dir."
  }
  rm -rf "$dest_app"
  mv "$staging" "$dest_app"

  # curl downloads carry no quarantine flag, but clear it in case anything added one.
  xattr -dr com.apple.quarantine "$dest_app" >/dev/null 2>&1 || true

  say ""
  say "NusaCode $2 is installed in $dest_app"
  say "Open it from Launchpad, or run: open -a NusaCode"
}

install_linux() {
  data_home=${XDG_DATA_HOME:-$HOME/.local/share}
  app_dir="$data_home/nusacode-desktop"
  app_path="$app_dir/NusaCode.AppImage"
  bin_dir="$HOME/.local/bin"
  # Not `nusacode`: that name belongs to the NusaCode agent CLI.
  link_path="$bin_dir/nusacode-desktop"
  desktop_dir="$data_home/applications"
  desktop_file="$desktop_dir/nusacode-desktop.desktop"

  mkdir -p "$app_dir" "$bin_dir" "$desktop_dir"
  # Copy then rename, so a running copy keeps its file and never sees a half-written one.
  cp "$1" "$app_path.new"
  chmod +x "$app_path.new"
  mv -f "$app_path.new" "$app_path"
  ln -sf "$app_path" "$link_path"

  # The AppImage keeps its icon inside, so fetch the same one for the menu entry. A missing icon
  # is cosmetic, never a reason to fail the install.
  icon_path="$app_dir/icon.png"
  curl -fsSL --proto '=https' --tlsv1.2 -o "$icon_path" \
    "https://raw.githubusercontent.com/$REPO/main/assets/prod/black-universal-1024.png" 2>/dev/null ||
    rm -f "$icon_path"
  icon_line=""
  if [ -f "$icon_path" ]; then
    icon_line="Icon=$icon_path"
  fi

  cat >"$desktop_file" <<EOF
[Desktop Entry]
Type=Application
Name=NusaCode
Comment=NusaCode Desktop
Exec="$app_path" %U
$icon_line
Terminal=false
Categories=Development;
StartupWMClass=com.nusagate.NusaCode
MimeType=x-scheme-handler/nusacode;
EOF
  # Lets the desktop pick up the nusacode:// handler without logging out.
  if command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database "$desktop_dir" >/dev/null 2>&1 || true
  fi

  say ""
  say "NusaCode $2 is installed in $app_path"
  say "Open it from your app menu, or run: nusacode-desktop"
  case ":${PATH:-}:" in
    *":$bin_dir:"*) ;;
    *) say "Note: $bin_dir is not on your PATH. Add it to run nusacode-desktop from a terminal." ;;
  esac
}

main() {
  need curl
  need uname
  need mktemp

  platform=$(detect_platform) || exit 1
  os=${platform% *}
  arch=${platform#* }
  if [ "$os" = macos ]; then
    preflight_macos
  fi

  tmp_dir=$(mktemp -d 2>/dev/null || mktemp -d -t nusacode) ||
    die "could not create a temporary folder."
  trap cleanup EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM HUP

  say "Looking up the NusaCode Desktop release..."
  fetch_release "$tmp_dir/release.json"
  tag=$(release_tag <"$tmp_dir/release.json")
  version=${tag#v}
  asset_urls <"$tmp_dir/release.json" >"$tmp_dir/assets.txt" || true

  asset=$(pick_asset "$os" "$arch" <"$tmp_dir/assets.txt") ||
    die "release ${tag:-?} has no download for $os $arch. See $RELEASES_PAGE"
  sums=$(pick_checksums <"$tmp_dir/assets.txt" || true)
  name=${asset##*/}

  say "Downloading $name..."
  download "$asset" "$tmp_dir/$name"
  verify_checksum "$tmp_dir/$name" "$name" "$sums"

  case "$os" in
    macos) install_macos "$tmp_dir/$name" "$version" ;;
    linux) install_linux "$tmp_dir/$name" "$version" ;;
  esac
}

main "$@"
