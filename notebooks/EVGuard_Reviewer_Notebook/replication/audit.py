"""Check decisions against saved scores. Regenerate per-block counts and bootstrap summaries."""
import numpy as np,pandas as pd,math
from pathlib import Path
out=Path('outputs')
tables=[]
for f in sorted(out.glob('*.csv')):
 r=pd.read_csv(f)
 with np.load(f.with_suffix('.npz')) as saved:
  for _,row in r.iterrows():
   key=f'{row.budget}_{row.aligned}'
   z=saved['test_'+key];c=saved['cal_'+key]
   assert len(z)==1129 and np.isfinite(z).all() and np.isfinite(c).all()
   q=np.sort(c)[math.ceil((len(c)+1)*.95)-1] if row.adaptive else 0.
   assert abs(float(q)-row.cutoff)<1e-5
   pred=z>q if row.adaptive else z>=0
   assert sum(pred[:912])==row.fp and sum(~pred[912:])==row.fn
   assert sum((c>q if row.adaptive else c>=q))==row.cal_fp
   for i,b in zip([6,7,10,12],np.split(pred[912:],[58,110,163])):
    assert row[f'missed_{i}']==sum(~b)
   rng=np.random.default_rng(20261218)
   record=row.to_dict()
   record['accuracy']=1-(row.fp+row.fn)/1129
   record['balanced_accuracy']=1-(row.fp/912+row.fn/217)/2
   record['FPR']=row.fp/912;record['FNR']=row.fn/217
   for i,b in enumerate(pred[:912].reshape(8,114)):record[f'benign_fp_{i+1}']=int(b.sum())
   # Uniform draws of contiguous blocks, no wraparound, exact length 912.
   cs=np.r_[0,np.cumsum(pred[:912])]
   for length in [19,38,76]:
    assert 912%length==0
    idx=rng.integers(0,913-length,size=(2000,912//length))
    frac=(cs[idx+length]-cs[idx]).sum(axis=1)/912
    record[f'low_{length}'],record[f'high_{length}']=np.quantile(frac,[.025,.975])
   tables.append(record)
df=pd.DataFrame(tables)
df.to_csv('verified.csv',index=False)
print('Verified',len(df),'rule evaluations from',len(list(out.glob("*.csv"))),'fits')
g=df.query('budget==230 and model=="TT"')
print(g.groupby(['source','aligned','adaptive'])[['fp','fn']].agg(['min','median','max']))
print(g[g.seed==42][['source','aligned','adaptive','fp','fn','low_38','high_38']])
print(df.query('budget==230 and model not in ("TT","XGB","LR","MD","RF") and aligned==0')[['source','model','adaptive','fp','fn','auc']])
