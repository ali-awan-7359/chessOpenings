#!/bin/sh
# Runs the browser tests in groups side by side. The ones that draw a lot in 3D go second, so they do not slow the rest.
set -u
status=0
run() {
  pids=
  for group in "$@"; do node scripts/e2e.mjs "$group" & pids="$pids $!"; done
  for p in $pids; do wait "$p" || status=1; done
}
run 'friends|computer|review:|engine|quiz' '^(?!.*(layout|friends|computer|review:|engine|quiz|themes|puzzle))'
run 'layout' 'themes' 'puzzle'
exit $status
