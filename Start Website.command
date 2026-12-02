#!/bin/zsh
cd -- "${0:A:h}" || exit 1
if [[ $(uname -m) == arm64 && -x ./runtime/darwin-arm64/bin/node ]]; then
  exec ./runtime/darwin-arm64/bin/node server.mjs --open
fi
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null; then
  print 'Install Node.js 24 or later, then open this file again.'
  read -k 1
  exit 1
fi
exec node server.mjs --open
