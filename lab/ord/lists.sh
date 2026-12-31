#!/bin/bash
# lists.sh ROOT TAG CORPUS: V/TAG-{fresh,work}.order from this commit, the second one from real work
set -euo pipefail; L=$(cd "$(dirname "$0")"; pwd); R=$1 V=${V:-/tmp/v}; C=config/scripts/desktop-build/orca-runtime-aot.order; mkdir -p $V/raw-$2 $V/rec-$2
bash $L/keep.sh $R; cd $R; export ORCAD_BUN_EXECUTABLE=$PWD/node_modules/bun/bin/bun.exe; s=$(date +%s%N)
KEEP=$V/raw-$2/r node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON config/scripts/desktop-build/build-lab.mjs --record-order; echo "record wall $(( ($(date +%s%N)-s)/1000000 )) ms: $2"
cp $C $V/$2-fresh.order; git checkout -q $C; rm config/scripts/desktop-build/build-lab.mjs
node $L/roles.mjs $V/raw-$2/r $V/rec-$2/run $3 $R $V/rec-$2/lists-tmp | cut -c1-1500
node $L/merge.mjs $R $V/$2-work.order strip $V/rec-$2/lists-tmp/{backend,scanner,chat,heavy}.order $V/raw-$2/r.{daemon,relay,cli}.order
