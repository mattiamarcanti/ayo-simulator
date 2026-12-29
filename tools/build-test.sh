#!/usr/bin/env bash
# Prepara il sito di prova per Cloudflare (vedi CLOUDFLARE.md e wrangler.jsonc): copia nella cartella dist/ solo i file che servono
# al gioco e scrive data/version.json, come fa pages.yml per il sito vero. Il gioco non ha bisogno di altri passaggi.
# Si può lanciare anche in locale: bash tools/build-test.sh
set -euo pipefail
cd "$(dirname "$0")/.."

REPO="mattiamarcanti/ayo-simulator"
OUT="dist"
BRANCH="${WORKERS_CI_BRANCH:-$(git rev-parse --abbrev-ref HEAD)}"
SHA="${WORKERS_CI_COMMIT_SHA:-$(git rev-parse HEAD)}"

rm -rf "$OUT"
mkdir -p "$OUT"

# i file del repository, tranne quelli che servono solo allo sviluppo
git ls-files -z \
  | grep -zEv '^(\.|piskels/|supabase/|tools/|wrangler\.jsonc$)|\.md$' \
  | tar --null -T - -cf - \
  | tar -xf - -C "$OUT"

# Cloudflare può scaricare solo l'ultimo commit: per contarli tutti serve la storia intera
if [ "$(git rev-parse --is-shallow-repository)" = "true" ]; then
  git fetch --quiet --unshallow --tags 2>/dev/null || echo "Storia dei commit non disponibile"
fi
if [ "$(git rev-parse --is-shallow-repository)" = "true" ]; then
  MINOR="$BRANCH"
else
  MINOR="v$(git rev-list --count HEAD)-$BRANCH"
fi

# versione = l'ultima release su GitHub; altrimenti l'ultimo tag, altrimenti "—"
VERSION=$(curl -fsS -m 10 "https://api.github.com/repos/$REPO/releases/latest" 2>/dev/null \
  | sed -n 's/.*"tag_name": *"\([^"]*\)".*/\1/p' | head -n 1 || true)
[ -n "$VERSION" ] || VERSION=$(git describe --tags --abbrev=0 2>/dev/null || echo "—")

printf '{\n  "version": "%s",\n  "minor": "%s",\n  "date": "%s",\n  "sha": "%s"\n}\n' \
  "$VERSION" "$MINOR" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$SHA" > "$OUT/data/version.json"
cat "$OUT/data/version.json"

# La pagina per gli indirizzi che non esistono (not_found_handling in wrangler.jsonc).
printf '<!DOCTYPE html>\n<html lang="it"><meta charset="utf-8"><title>Pagina non trovata</title><p>Pagina non trovata. <a href="/">Torna al gioco</a></p></html>\n' > "$OUT/404.html"

echo "Pronto: $(find "$OUT" -type f | wc -l) file, $(du -sh "$OUT" | cut -f1)"
