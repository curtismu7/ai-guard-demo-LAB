#!/bin/bash
# No AI attribution anywhere (owner rule 2026-11-07): fail on a banned credit in
# the checked-out tracked tree or any commit introduced by the checked range.
# Historical commits outside that range are printed as disclosed baseline counts,
# never fatal. The workflow supplies the PR base or the previous main as the base.
# Matching text is never printed. Usage: check-no-ai-attribution.sh --range BASE...HEAD
set -u
# Bracketed first letters keep the checker from matching itself.
pat='[G]enerated with \[?[C]laude Code|[C]o-[A]uthored-[B]y:'
range="${ATTRIBUTION_RANGE:-}"
if [ "${1:-}" = "--range" ]; then range="${2:-}"; shift 2; fi
if [ "$#" != "0" ] || [ -z "$range" ]; then
  echo "FAIL    supply --range <base>..<tip> (pull requests use base...github.sha; pushes use before...after)" >&2
  exit 1
fi
if ! [[ "$range" =~ ^([0-9a-fA-F]{40})(\.\.\.?)([0-9a-fA-F]{40})$ ]]; then
  echo "FAIL    the attribution range needs two full 40-character commit SHAs" >&2
  exit 1
fi
base="${BASH_REMATCH[1]}"
tip="${BASH_REMATCH[3]}"
if ! git cat-file -e "$base^{commit}" 2>/dev/null || ! git cat-file -e "$tip^{commit}" 2>/dev/null; then
  echo "FAIL    attribution base or tip is missing; fetch full PR/push history and its base" >&2
  exit 1
fi
cd "$(git rev-parse --show-toplevel)" || exit 1
# Ancestral base fails closed on resets and before narrowing the event range.
if ! git merge-base --is-ancestor "$base" "$tip"; then
  echo "FAIL    attribution base must be an ancestor of the tip" >&2
  exit 1
fi
status=0

tree=$(git grep -lIiE "$pat" -- . ':(exclude)scripts/check-no-ai-attribution.sh' 2>/dev/null || true)
tree_count=$(printf '%s' "$tree" | grep -c . || true)
echo "tracked files with an AI-attribution credit: $tree_count"
if [ "$tree_count" != "0" ]; then printf '%s\n' "$tree" | sed 's/^/  /'; status=1; fi

bad=0
bad_snapshots=0
while read -r h; do
  [ -n "$h" ] || continue
  if git log -1 --format=%B "$h" | grep -qiE "$pat"; then bad=$((bad+1)); echo "  commit ${h:0:7}"; fi
  snapshots=$(git grep -lIiE "$pat" "$h" -- . ':(exclude)scripts/check-no-ai-attribution.sh' 2>/dev/null || true)
  if [ -n "$snapshots" ]; then
    bad_snapshots=$((bad_snapshots+1))
    printf '%s\n' "$snapshots" | sed "s/^/  new file snapshot: ${h:0:7} /"
  fi
done < <(git rev-list "$base..$tip")
echo "new commits in this event with an AI-attribution credit: $bad"
echo "new commits introducing an AI-attribution credit in files: $bad_snapshots"
[ "$bad" != "0" ] && status=1
[ "$bad_snapshots" != "0" ] && status=1

inherited=0
while read -r h; do
  [ -n "$h" ] || continue
  if git log -1 --format=%B "$h" | grep -qiE "$pat"; then inherited=$((inherited+1)); fi
done < <(git rev-list "$base")
echo "inherited non-fatal commit-message credits at base: $inherited"
[ "$status" != "0" ] && echo "FAIL    remove the credit from the new commit or tracked file (rule: never write it in a commit, PR body, issue, comment or file)" >&2
exit $status