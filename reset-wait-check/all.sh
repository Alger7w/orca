# all.sh <part>: isolation first, then the part's cases on the PR.
set -uo pipefail
d=$RUNNER_TEMP/check; cd "$d"; N=$(node -p 'fs.realpathSync(process.execPath)'); mac=; [ "$(uname)" = Darwin ] && mac=1
one(){ "$N" run.mjs "$1" "$2" "$3" > "$OUT_DIR/$1-$2.log" 2>&1; local r=$?; echo "$1 $2 exit $r at $(( $(date +%s) - STARTED ))s"; grep -h '"RESULT"\|driverError' "$OUT_DIR/$1-$2.log" | cut -c1-400
 if [ $r != 0 ]; then mkdir -p "$OUT_DIR/db-$1-$2"; find "r/$1-$2/data" \( -name '*.db' -o -name '*.db-wal' \) -size -20M -exec cp {} "$OUT_DIR/db-$1-$2/" \; ; fi; }
run(){ if [ $(( $(date +%s) - STARTED )) -gt 5200 ]; then echo "SKIPPED $1: out of time" | tee -a "$OUT_DIR/skipped"; return; fi; one new "$1" "$2"; }
lane(){ local s=$1 c; shift; for c in "$@"; do run $c $s; done; }
for b in new; do "$N" run.mjs $b iso 0 | tee -a "$OUT_DIR/iso.log"; [ "${PIPESTATUS[0]}" = 0 ] || { echo "Isolation not proven, stopping"; exit 1; }; done
if [ $mac ]; then case $1 in 1) C1="home restart give"; C2="off switchhome switchown switchplain";; 2) C1="five quiet"; C2=;; esac
else C1="home restart give five"; C2="off quiet switchhome switchown switchplain"; fi
names(){ local p=$1 c l; shift; for c in "$@"; do l=system; case $c in switch*) l=saved;; esac; echo "$p-$l-$c"; done; }
# never more apps at once than in the earlier runs: two on a Mac, four on Linux
if [ $mac ]; then lane 0 $(names codex $C1 $C2) & l=$!; lane 1 $(names claude $C1 $C2); wait $l
else lane 0 $(names codex $C1) & a=$!; lane 1 $(names codex $C2) & b=$!; lane 2 $(names claude $C1) & c=$!; lane 3 $(names claude $C2); wait $a $b $c; fi
echo finished
