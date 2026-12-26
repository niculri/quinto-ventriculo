#!/bin/sh
# Stops a push whose code the tests do not cover whole, or whose tests fail. Reads git's refs on the standard input; what
# is measured is this folder, so it has to be what is pushed. A tree that passed is not measured again.

CODE="apps packages db package.json package-lock.json vitest.config.ts tsconfig.base.json"
passed="$(git rev-parse --absolute-git-dir)/qv-covered-tree"

measured=""
while read -r _ sha _ _; do
  case "$sha" in '' | *[!0]*) ;; *) continue ;; esac
  [ -n "$sha" ] || continue
  # Against the empty tree when this clone has no `origin/main`.
  base=$(git merge-base origin/main "$sha" 2>/dev/null) || base=$(git hash-object -t tree /dev/null)
  # shellcheck disable=SC2086
  git diff --quiet "$base" "$sha" -- $CODE && continue
  tree=$(git rev-parse "$sha^{tree}") || exit 1
  [ "$tree" = "$measured" ] && continue
  [ "$tree" = "$(cat "$passed" 2>/dev/null)" ] && continue

  # shellcheck disable=SC2086
  if ! git diff --quiet "$sha" -- $CODE || [ -n "$(git ls-files --others --exclude-standard -- $CODE)" ]; then
    echo "pre-push: esta carpeta no es igual a lo que vas a subir, así que no puedo medir su cobertura." >&2
    echo "  Haz commit de lo que falta, o sube la rama desde su propia carpeta." >&2
    exit 1
  fi

  # All of it, not what changed: a test taken away uncovers code that did not. `nice`, for the computer to stay usable.
  echo "pre-push: midiendo la cobertura antes de subir (unos 3 minutos)…"
  if ! QV_COVERAGE=1 nice -n 10 npx vitest run --coverage --reporter=dot --silent=passed-only; then
    echo "pre-push: una prueba falla o hay código sin cubrir (arriba dice cuál). El push se canceló." >&2
    exit 1
  fi
  measured=$tree
  echo "$tree" >"$passed"
done
exit 0
