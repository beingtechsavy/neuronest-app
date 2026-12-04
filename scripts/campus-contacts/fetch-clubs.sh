#!/usr/bin/env bash
# Fetches club leads from the Exa API and saves raw JSON for processing.
# Usage: bash scripts/campus-contacts/fetch-clubs.sh <EXA_API_KEY>

set -u
KEY="${1:-}"
if [ -z "$KEY" ]; then
  echo "Usage: bash scripts/campus-contacts/fetch-clubs.sh <EXA_API_KEY>"
  exit 1
fi

OUT="$(dirname "$0")/raw"
mkdir -p "$OUT"

queries=(
  "neurodiversity club university student organization contact email"
  "ADHD club college student organization contact email"
  "ADHD society university students union contact email"
  "neurodivergent society university students union email"
  "neurodiversity student alliance college club officers email"
  "ADHD student association university club contact"
  "neurodivergent student club campuslabs engage organization"
  "ADHD support group university students club email contact"
)

i=0
for q in "${queries[@]}"; do
  i=$((i + 1))
  echo "→ $i ${q}"
  curl -s https://api.exa.ai/search \
    -H "x-api-key: $KEY" \
    -H "Content-Type: application/json" \
    -d "$(printf '{"query":"%s","numResults":10,"contents":{"text":{"maxCharacters":800}}}' "$q")" \
    -o "$OUT/q$i.json"
  sleep 1
done

echo
echo "Saved to $OUT"
ls -1 "$OUT"
