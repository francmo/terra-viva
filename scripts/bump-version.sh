#!/bin/bash
# Aggiorna la versione in tutti i file del progetto
# Uso: ./scripts/bump-version.sh 0.4.6

set -e
NEW="$1"
if [ -z "$NEW" ]; then echo "Uso: $0 <versione>"; exit 1; fi

# Trova la versione attuale dal package.json
OLD=$(grep '"version"' package.json | head -1 | sed 's/.*"\([0-9][0-9.]*\)".*/\1/')
echo "Aggiornamento: $OLD → $NEW"

# package.json
sed -i '' "s/\"version\": \"$OLD\"/\"version\": \"$NEW\"/" package.json
npm version "$NEW" --no-git-tag-version --allow-same-version > /dev/null  # package-lock.json

# WelcomeScreen
sed -i '' "s/v$OLD/v$NEW/g" src/ui/WelcomeScreen.js

# Service Worker
sed -i '' "s/terra-viva-v$OLD/terra-viva-v$NEW/" public/sw.js

echo "Versione aggiornata a $NEW in:"
echo "  - package.json e package-lock.json"
echo "  - src/ui/WelcomeScreen.js"
echo "  - public/sw.js"
