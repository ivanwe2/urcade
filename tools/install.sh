#!/bin/sh
# Installs Urcade @VERSION@ on macOS or Linux, for you alone, and starts it:
#   curl -fsSL https://github.com/ivanwe2/urcade/releases/latest/download/install.sh | sh
# It writes to ~/.local/lib/urcade and ~/.local/bin/urcade, and nowhere else.
set -eu

fail() { echo "$1" >&2; exit 1; }

# A function, so a download that breaks off in the middle runs nothing.
main() {
  version='@VERSION@'
  from=${URCADE_FROM:-https://github.com/ivanwe2/urcade/releases/download/v$version}

  machine=$(uname -m)
  # A terminal that runs in Apple's translation says it's an Intel Mac.
  [ "$(sysctl -n sysctl.proc_translated 2>/dev/null || true)" != 1 ] || machine=arm64
  case "$(uname -s) $machine" in
    'Darwin arm64') name=macos-arm64 sum='@macos-arm64@' ;;
    'Darwin x86_64') name=macos-x64 sum='@macos-x64@' ;;
    'Linux x86_64') name=linux-x64 sum='@linux-x64@' ;;
    'Linux aarch64' | 'Linux arm64') name=linux-arm64 sum='@linux-arm64@' ;;
    *) fail "There's no Urcade for $(uname -s) on $machine yet." ;;
  esac

  lib=$HOME/.local/lib
  bin=$HOME/.local/bin
  mkdir -p "$lib" "$bin"
  new=$(mktemp -d "$lib/urcade-new.XXXXXX")
  # Whatever goes wrong, the version from before comes back.
  trap '[ -e "$lib/urcade" ] || [ ! -e "$new/before" ] || mv "$new/before" "$lib/urcade"; rm -rf "$new"' EXIT
  trap 'exit 1' INT TERM HUP

  echo "Downloading Urcade $version for $name, about 100 MB"
  curl -fL --progress-bar -o "$new/urcade.tar.gz" "$from/urcade-$name.tar.gz"
  if command -v sha256sum >/dev/null; then got=$(sha256sum "$new/urcade.tar.gz"); else got=$(shasum -a 256 "$new/urcade.tar.gz"); fi
  [ "${got%% *}" = "$sum" ] || fail "The download isn't the file we released, so nothing was installed. Try again, and tell us if it stays that way."

  tar -xzf "$new/urcade.tar.gz" -C "$new"
  if [ -e "$lib/urcade" ]; then mv "$lib/urcade" "$new/before"; fi
  mv "$new/urcade" "$lib/urcade"
  ln -sf "$lib/urcade/urcade" "$bin/urcade"
  rm -rf "$new"
  trap - EXIT

  case ":$PATH:" in
    *":$bin:"*) echo 'Installed. Next time, start it with: urcade' ;;
    *) echo "Installed. Next time, start it with: $bin/urcade" ;;
  esac
  [ -z "${URCADE_NO_START:-}" ] || return 0
  echo
  exec "$lib/urcade/urcade" </dev/null
}

main
