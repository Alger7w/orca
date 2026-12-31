"""judge.py DIR: medians per build, and paired rounds against `committed`."""
import json,sys,glob,os,re
from statistics import median
runs={}
for f in glob.glob(sys.argv[1]+'/m-*/result.json'):
  _,s,v,r=os.path.basename(os.path.dirname(f)).split('-'); runs.setdefault(s,{}).setdefault(v,{})[int(r)]=json.load(open(f))
for s,by in sorted(runs.items()):
  print('==',s)
  for w in('started','worked'):
    tot=lambda x:sum(p['pss'] or p['rss'] for p in x[w].values())
    for v,rs in by.items():
      ok={r:x for r,x in rs.items() if w in x and 'error' not in x}
      if not ok: print(w,v,'NO RESULT',[x.get('error','')[:200] for x in rs.values()]); continue
      b=by.get('committed',{}); d=[tot(x)-tot(b[r]) for r,x in ok.items() if r in b and w in b[r]]
      g=lambda k,f:median(f(x[w][k]) for x in ok.values())
      print(f"{w:8}{v:10} n={len(ok)}/{len(rs)} total {median(map(tot,ok.values())):6.1f} own {median(sum(p['own'] for p in x[w].values()) for x in ok.values()):5.1f} vs committed {median(d):+5.1f} [{min(d):+.1f} {max(d):+.1f}] | code "+' '.join(f"{k} {g(k,lambda p:p['code']):.1f}" for k in next(iter(ok.values()))[w])+(f" | commit {median(sum(p['commit'] for p in x[w].values()) for x in ok.values()):.1f}" if 'commit' in next(iter(next(iter(ok.values()))[w].values())) else ''))
