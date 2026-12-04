#!/usr/bin/env sh
# Rebuilds the minified Card Studio assets that ship in the theme.
#   readable sources:  optiq-card-studio-src/*.js, *.css   (edit these)
#   shipped output:    optiq-live-theme/assets/optiq-*.js, optiq-cardstudio.css
# Needs Node. Terser and clean-css are fetched by npx on first run.
set -e
cd "$(dirname "$0")"
OUT=../optiq-live-theme/assets
for f in optiq-qr optiq-cardstudio-data optiq-cardstudio-render optiq-cardstudio-templates optiq-cardstudio-app optiq-cardstudio-extras; do
  { printf '/*! OPTIQ Card Studio - minified build of optiq-card-studio-src/%s.js */\n' "$f"
    npx --yes terser "$f.js" --compress passes=2 --mangle --format quote_style=1; } > "$OUT/$f.js"
done
{ printf '/*! OPTIQ Card Studio - minified build of optiq-card-studio-src/optiq-cardstudio.css */\n'
  npx --yes clean-css-cli -O1 optiq-cardstudio.css; } > "$OUT/optiq-cardstudio.css"
