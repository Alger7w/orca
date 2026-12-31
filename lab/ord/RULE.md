# Start order of the shipped orca-runtime: what counts

Four builds of one commit: `none` (no list), `committed` (the list in the repo), `fresh` (the repo's own --record-order at this commit), `work` (recorded while the helpers do real work).
Recorded on corpus seed 11 (4 MB). Measured on corpus seed 99 (24 MB), so no build is measured on what it was recorded on.

- Memory: usage service, session scanner, chat reader host and worktree host run together. The number is their summed PSS, 6 s after start and 8 s after work. Five rounds, build order rotated, page cache dropped before each. Median.
- A list "gives real memory back" when its median is at least 1 MB below `committed` on both chips and no more than one of the five paired rounds goes the other way.
- Start: spawn to ready, one helper at a time, 15 warm rounds and 5 with a dropped cache, rotated. A list fails if a helper's warm median is more than 5% slower than `committed`.
- Cost: wall time of the recording step and of one build.
- Windows (x64, one job): same driver with the list recorded on Linux x64; working set, private working set and commit. Reported, not judged.
- Missing or failed rounds are reported and count against the list.
