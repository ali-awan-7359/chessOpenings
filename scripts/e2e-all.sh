#!/bin/sh
# Runs the browser tests in four groups side by side.
set -u
status=0
node scripts/e2e.mjs 'layout' & a=$!
node scripts/e2e.mjs 'friends|computer|review:|engine|quiz' & b=$!
node scripts/e2e.mjs '^(?!.*(layout|friends|computer|review:|engine|quiz|themes))' & c=$!
node scripts/e2e.mjs 'themes' & d=$!
for p in $a $b $c $d; do wait $p || status=1; done
exit $status
