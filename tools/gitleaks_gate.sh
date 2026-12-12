#!/bin/bash
# tools/gitleaks_gate.sh: secret scan with default rules only and --self-test.
set -u
here=$(cd "$(dirname "$0")" && pwd)
LEAK=3
infra(){ echo "gitleaks gate: could not verify: $* (infrastructure, not a finding)" >&2; exit 2; }
gl=$(command -v -- "${1:-}" 2>/dev/null || true)
[ -n "${1:-}" ] && [ -n "$gl" ] && [ -x "$gl" ] || infra "no gitleaks binary at '${1:-}'"

scan(){
  local src=$1 line
  shift
  git -C "$src" rev-parse --git-dir >/dev/null 2>&1 || { echo "gitleaks gate: $src is not a git repository"; return 2; }
  if [ -e "$src/.gitleaks.toml" ]; then
    echo "gitleaks gate: $src/.gitleaks.toml exists. Remove it so default rules apply."
    return 1
  fi
  if [ -f "$src/.gitleaksignore" ]; then
    while IFS= read -r line || [ -n "$line" ]; do
      case "$line" in "" | \#*) continue ;; esac
      echo "::warning::suppressed by .gitleaksignore: $line"
    done < "$src/.gitleaksignore"
  fi
  env -u GITLEAKS_CONFIG -u GITLEAKS_CONFIG_TOML "$gl" git "$@" --redact --verbose --no-banner --ignore-gitleaks-allow \
    --gitleaks-ignore-path "$src" --exit-code "$LEAK" "$src"
  case $? in 0) return 0 ;; "$LEAK") return 1 ;; *) return 2 ;; esac
}

self_test(){
  local rc bad=0 dummy
  w=$(mktemp -d); trap 'rm -rf "$w"' EXIT
  seed(){
    mkdir -p "$1" && git -C "$1" init -q && printf '%s\n' "$3" > "$1/$2" && git -C "$1" add -A &&
      git -C "$1" -c user.name=self-test -c user.email=self-test@example.invalid -c commit.gpgsign=false commit -qm seed
  }
  dummy=ghp_$(LC_ALL=C tr -dc 'A-Za-z0-9' < /dev/urandom | head -c 36)
  [ ${#dummy} = 40 ] || infra "could not make the dummy"
  {
    seed "$w/seeded" settings.txt "token = $dummy" &&
    seed "$w/clean" notes.txt "nothing secret here" &&
    seed "$w/allowed" settings.txt "token = $dummy # gitleaks:allow" &&
    seed "$w/envconfig" settings.txt "token = $dummy" &&
    mkdir -p "$w/configured" && printf '[allowlist]\npaths = ['"'''.*'''"']\n' > "$w/configured/.gitleaks.toml" &&
    cp "$w/configured/.gitleaks.toml" "$w/allow-all.toml" &&
    seed "$w/configured" settings.txt "token = $dummy" &&
    mkdir -p "$w/ignored" && printf '# a comment\nabc123:notes.txt:generic-api-key:1\n' > "$w/ignored/.gitleaksignore" &&
    seed "$w/ignored" notes.txt "nothing secret here" &&
    seed "$w/staged" notes.txt "nothing secret here" && printf 'token = %s\n' "$dummy" > "$w/staged/settings.txt" &&
      git -C "$w/staged" add settings.txt &&
    mkdir -p "$w/notgit" && printf 'not a repository\n' > "$w/notgit/notes.txt"
  } >/dev/null || infra "could not seed the repositories"

  check(){
    if [ "$rc" = "$2" ]; then echo "self-test: ok    $1: $3"; return; fi
    echo "self-test: WRONG $1 exits $rc, wants $2 ($3)"; bad=1
    grep -qF -- "$dummy" "$w/$1.log" || sed 's/^/    | /' "$w/$1.log"
  }
  scan "$w/seeded" > "$w/seeded.log" 2>&1; rc=$?
  check seeded 1 "a seeded token is found"
  if grep -qF -- "$dummy" "$w/seeded.log"; then echo "self-test: WRONG seeded: the log prints the token"; bad=1
  else echo "self-test: ok    seeded: the token is redacted in the log"
  fi
  scan "$w/clean" > "$w/clean.log" 2>&1; rc=$?
  check clean 0 "a clean repository passes"
  scan "$w/allowed" > "$w/allowed.log" 2>&1; rc=$?
  check allowed 1 "a gitleaks:allow comment does not hide a token"
  GITLEAKS_CONFIG=$w/allow-all.toml GITLEAKS_CONFIG_TOML=$(cat "$w/allow-all.toml") scan "$w/envconfig" > "$w/envconfig.log" 2>&1; rc=$?
  check envconfig 1 "GITLEAKS_CONFIG and GITLEAKS_CONFIG_TOML are ignored"
  scan "$w/configured" > "$w/configured.log" 2>&1; rc=$?
  check configured 1 "a .gitleaks.toml in the tree is refused"
  scan "$w/ignored" > "$w/ignored.log" 2>&1; rc=$?
  check ignored 0 "a .gitleaksignore is allowed"
  scan "$w/staged" --staged > "$w/staged.log" 2>&1; rc=$?
  check staged 1 "a staged token is found by --staged"
  scan "$w/notgit" > "$w/notgit.log" 2>&1; rc=$?
  check notgit 2 "a directory that is not a git repository cannot be verified"
  [ $bad = 0 ] && echo "self-test: the gate behaves" || { echo "self-test: the gate is broken"; return 1; }
}

report(){
  case $1 in
    0) echo "gitleaks gate: clean ($2)" ;;
    1) echo "gitleaks gate: refused ($2; values redacted)." ;;
    *) infra "gitleaks did not finish the scan ($2)" ;;
  esac
  exit "$1"
}

echo "gitleaks gate: $("$gl" version 2>/dev/null || echo 'unknown version') at $gl"
case "${2:-}" in
  --self-test) self_test; exit ;;
  --staged) scan "$(git rev-parse --show-toplevel 2>/dev/null || pwd)" --staged; report $? "the staged changes" ;;
  "") scan "$(cd "$here/.." && pwd)"; report $? "the whole history" ;;
  *) echo "usage: bash tools/gitleaks_gate.sh GITLEAKS [--staged|--self-test]"; exit 2 ;;
esac
