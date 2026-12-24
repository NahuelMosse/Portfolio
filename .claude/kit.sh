#!/bin/sh
# The kit binary of this checkout: `kit.sh fetch` puts .claude/bin/<binver>/kit[.exe] in place; any other arguments run it
# (fetching first when it is missing), so `.claude/kit X` is `kit X`. POSIX sh: Git Bash, Linux and macOS.
#
# Source of the binary: asset kit-<os>-<arch>[.exe] of the release kitbin-<binver>, its sha256 listed in .claude/bin.json.
#   KIT_BIN_URL    base URL that replaces GitHub (a mirror, a file server): <base>/<asset>
#   KIT_CACHE_DIR  download cache, default ${XDG_CACHE_HOME:-~/.cache}/sdd-kit (%LOCALAPPDATA%\sdd-kit on Windows)
# Without KIT_BIN_URL: `gh release download` when gh is authenticated (the repo may be private), then curl or wget.

kd=$(cd "$(dirname "$0")" && pwd) || exit 1
bin="$kd/bin"

say() { printf 'kit: %s\n' "$*" >&2; }

version=$(tr -d ' \r\n' < "$kd/bin.version" 2>/dev/null)
if [ -z "$version" ]; then say "no .claude/bin.version: this kit has no binary release"; exit 1; fi

case "$(uname -s 2>/dev/null)" in
  MINGW*|MSYS*|CYGWIN*|Windows_NT) os=windows; exe=kit.exe; ext=.exe ;;
  Linux) os=linux; exe=kit; ext= ;;
  Darwin) os=darwin; exe=kit; ext= ;;
  *) say "unsupported system $(uname -s)"; exit 1 ;;
esac
case "$(uname -m 2>/dev/null)" in
  x86_64|amd64|AMD64) arch=x64 ;;
  arm64|aarch64|ARM64) arch=arm64 ;;
  *) say "unsupported architecture $(uname -m)"; exit 1 ;;
esac
target="$os-$arch"
asset="kit-$target$ext"
dest="$bin/$version/$exe"

# The file goes through stdin: sha256sum prefixes a backslash to the line when the name of the file has one (Windows paths).
sha_of() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum < "$1" | cut -d' ' -f1
  elif command -v shasum >/dev/null 2>&1; then shasum -a 256 < "$1" | cut -d' ' -f1
  else return 1; fi
}

download() { # $1 url, $2 output file
  if command -v curl >/dev/null 2>&1; then curl -fsSL --retry 1 --connect-timeout 10 --max-time 50 -o "$2" "$1"
  elif command -v wget >/dev/null 2>&1; then wget -q -T 50 -O "$2" "$1"
  else say "neither curl nor wget is installed"; return 1; fi
}

fetch_asset() { # $1 output file
  if [ -n "$KIT_BIN_URL" ]; then download "${KIT_BIN_URL%/}/$asset" "$1"; return; fi
  repo=$(sed -n 's/^ *"repo": *"\([^"]*\)".*/\1/p' "$kd/bin.json")
  if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
    gdir="$1.gh"; rm -rf "$gdir"; mkdir -p "$gdir"
    if gh release download "kitbin-$version" -R "$repo" -p "$asset" -D "$gdir" --clobber >/dev/null 2>&1 && [ -f "$gdir/$asset" ]; then
      mv "$gdir/$asset" "$1"; rm -rf "$gdir"; return 0
    fi
    rm -rf "$gdir"
  fi
  download "https://github.com/$repo/releases/download/kitbin-$version/$asset" "$1"
}

cache_root() {
  if [ -n "$KIT_CACHE_DIR" ]; then printf '%s' "$KIT_CACHE_DIR"
  elif [ "$os" = windows ] && [ -n "$LOCALAPPDATA" ]; then printf '%s/sdd-kit' "$(cygpath -u "$LOCALAPPDATA" 2>/dev/null || printf '%s' "$LOCALAPPDATA")"
  else printf '%s/sdd-kit' "${XDG_CACHE_HOME:-$HOME/.cache}"; fi
}

# Copies the cached binary into .claude/bin/<binver>/ through a temp name and an atomic mv, then drops the other versions.
install_from() { # $1 cached file
  mkdir -p "$bin/$version" || return 1
  cp "$1" "$dest.$$" && chmod +x "$dest.$$" && mv -f "$dest.$$" "$dest" || { rm -f "$dest.$$"; return 1; }
  for old in "$bin"/*/; do
    [ -d "$old" ] || continue
    [ "$(basename "$old")" = "$version" ] || rm -rf "$old" 2>/dev/null
  done
  rm -f "$bin/.fetch-failed"
}

fetch() {
  [ -x "$dest" ] && return 0
  want=$(sed -n "s/^ *\"$target\": *\"\([0-9a-fA-F]*\)\".*/\1/p" "$kd/bin.json" 2>/dev/null)
  if [ -z "$want" ]; then say "bin.json has no hash for $target"; return 1; fi
  cache="$(cache_root)/$version"
  mkdir -p "$cache" || { say "cannot create $cache"; return 1; }
  cached="$cache/$asset"

  # One downloader at a time per version: mkdir is atomic. A lock older than 3 minutes belongs to a dead process.
  lock="$cache/.lock"; tries=0
  until mkdir "$lock" 2>/dev/null; do
    if [ -n "$(find "$lock" -maxdepth 0 -mmin +3 2>/dev/null)" ]; then rmdir "$lock" 2>/dev/null; continue; fi
    tries=$((tries + 1))
    if [ "$tries" -gt 90 ]; then say "timed out waiting for another download ($lock)"; return 1; fi
    [ -x "$dest" ] && return 0
    sleep 1
  done
  trap 'rmdir "$lock" 2>/dev/null' EXIT
  [ -x "$dest" ] && return 0

  if [ -f "$cached" ] && [ "$(sha_of "$cached")" = "$want" ]; then install_from "$cached"; return; fi
  part="$cache/.$asset.$$"
  if ! fetch_asset "$part"; then rm -f "$part"; say "could not download $asset of kitbin-$version"; return 1; fi
  got=$(sha_of "$part") || { rm -f "$part"; say "no sha256sum or shasum to check the download"; return 1; }
  if [ "$got" != "$want" ]; then rm -f "$part"; say "sha256 of $asset is $got, bin.json says $want: download rejected"; return 1; fi
  mv -f "$part" "$cached" && install_from "$cached"
}

if [ "$1" = fetch ]; then
  fetch || exit 1
  printf 'kit %s (%s) is in %s\n' "$version" "$target" "$dest"
  exit 0
fi

fetch || { say "manual fetch: sh .claude/kit.sh fetch"; exit 1; }
# exec does not run the EXIT trap: the lock goes first
[ -n "$lock" ] && rmdir "$lock" 2>/dev/null
exec "$dest" "$@"
