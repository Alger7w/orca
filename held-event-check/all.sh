# all.sh <part>: isolation first, then the part's cases, the base and the PR side by side.
set -uo pipefail
d=$RUNNER_TEMP/check; cd "$d"; N=$(node -p 'fs.realpathSync(process.execPath)'); mac=; [ "$(uname)" = Darwin ] && mac=1
one(){ "$N" run.mjs "$1" "$2" "$3" > "$OUT_DIR/$1-$2.log" 2>&1; local r=$?; echo "$1 $2 exit $r at $(( $(date +%s) - STARTED ))s"; grep -h '"RESULT"\|driverError' "$OUT_DIR/$1-$2.log" | cut -c1-400
 if [ $r != 0 ]; then mkdir -p "$OUT_DIR/db-$1-$2"; find "r/$1-$2/data" \( -name '*.db' -o -name '*.db-wal' \) -size -20M -exec cp {} "$OUT_DIR/db-$1-$2/" \; ; fi; }
pair(){ if [ $(( $(date +%s) - STARTED )) -gt 5200 ]; then echo "SKIPPED $1: out of time" | tee -a "$OUT_DIR/skipped"; return; fi; one old "$1" "$2" & local a=$!; one new "$1" $(($2+1)) & wait $a; wait $!; }
lane(){ local s=$1 c; shift; for c in "$@"; do pair $c $s; done; }
for b in old new; do "$N" run.mjs $b iso 0 | tee -a "$OUT_DIR/iso.log"; [ "${PIPESTATUS[0]}" = 0 ] || { echo "Isolation not proven, stopping"; exit 1; }; done
if [ $mac ]; then case $1 in 1) C="hold nolimit stop";; 2) C="holdrestart typed";; 3) C="sched cancelled";; 4) C="manual newhome failure";; 5) C="settingoff asleep closed";; esac
else case $1 in 1) C="hold holdrestart typed nolimit";; 2) C="sched manual cancelled failure stop";; 3) C="newhome settingoff asleep closed";; esac; fi
names(){ local p=$1 c l; shift; for c in "$@"; do l=system; [ $c = manual ] && l=saved; echo "$p-$l-$c"; done; }
if [ $mac ]; then lane 0 $(names codex $C) $(names claude $C); else lane 0 $(names codex $C) & l=$!; lane 2 $(names claude $C); wait $l; fi
echo finished
