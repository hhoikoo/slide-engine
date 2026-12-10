#!/bin/bash
# Regression gate for merge_steps.py: merge every gallery series with the version on
# BASE_REF (default main) and with this checkout, and diff the results.
# usage: engine/motion-tools/regress.sh BASE_REF GALLERY_ROOT   (or GALLERY=folder instead of the argument)
# GALLERY_ROOT holds the sets of step files (read only). Exit 1 when a static part
# turns into a replaced part; list a series in ALLOW=name1,name2 once that is intended.
set -u
here="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
base_ref="${1:-main}"
G="${2:-${GALLERY:-}}"
[ -n "${G}" ] && [ -d "${G}" ] || { echo "regress.sh: give the gallery folder as the second argument or in GALLERY" >&2; exit 2; }
tmp="$(mktemp -d)"
git -C "${here}" show "${base_ref}:engine/motion-tools/merge_steps.py" > "${tmp}/base.py" || exit 2
sets() {
  for d in "$G"/gallery-cs/src/*/; do n=$(basename "$d"); echo "cs-$n $(ls "$d$n"?.svg | tr '\n' ' ')"; done
  for n in $(ls "$G"/gallery-ml/deck/images/src/*.svg | sed 's/.*\/\(f[0-9]*\)[a-z]\.svg/\1/' | sort -u); do echo "ml-$n $(ls "$G"/gallery-ml/deck/images/src/"$n"?.svg | tr '\n' ' ')"; done
  for n in $(ls "$G"/gallery-math/work/steps/*.svg | sed 's/.*\/\(f[0-9]*\)[a-z]\.svg/\1/' | sort -u); do echo "math-$n $(ls "$G"/gallery-math/work/steps/"$n"?.svg | tr '\n' ' ')"; done
  for d in "$G"/gallery-decks/work/f0*/; do n=$(basename "$d"); echo "decks-$n $(ls "$d$n"?.svg | tr '\n' ' ')"; done
}
sets | python3 "${here}/regress.py" "${tmp}/base.py" "${here}/merge_steps.py"
rc=$?
rm -r "${tmp:?}"
exit "${rc}"
