import os,sys,copy,json,time,math
from pathlib import Path
import numpy as np,pandas as pd,torch
from model import TemporalTransformer
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import roc_auc_score
torch.set_num_threads(1)
F=json.load(open('model_config.json'))['feature_names']
df=pd.read_csv(os.environ.get('EV_DATA','binary_dos_benign_with_runs.csv'),usecols=F+['run_id','target','State'])
runs={int(i):np.log1p(q[F].to_numpy(float)) for i,q in df.groupby('run_id')}
assert sum(map(len,runs.values()))==3167 and all(np.isfinite(v).all() for v in runs.values())
test=[6,7,10,12]
out=Path('outputs');out.mkdir(exist_ok=True)
def run(s,kind,seed):
 t=6-s
 key=f'{s}_{kind}_{seed}'
 np.random.seed(seed);torch.manual_seed(seed)
 ids=[s]+[i for i in runs if i>12 and (kind not in ('idle','charging') or (i in [14,15,17,37])==(kind=='charging'))]
 tr={i:runs[i][:int(len(runs[i])*.8)] for i in ids}
 va={i:runs[i][len(tr[i]):] for i in ids}
 sc=StandardScaler().fit(np.vstack(list(tr.values())))
 def w(x,delta=0):
  z=sc.transform(x+delta).astype('float32')
  return np.lib.stride_tricks.sliding_window_view(z,10,axis=0).transpose(0,2,1).copy()
 def dataset(q):
  x=np.vstack([w(v) for v in q.values()])
  y=np.concatenate([np.full(len(v)-9,i!=s,dtype='float32') for i,v in q.items()])
  return x,y
 x,y=dataset(tr);v,h=dataset(va)
 assert len(x)==1307 or kind in ('idle','charging')
 weight=(len(y)-y.sum())/y.sum()
 epoch=0
 if kind in ['LR','RF','XGB','MD']:
  from sklearn.linear_model import LogisticRegression
  from sklearn.ensemble import RandomForestClassifier
  from sklearn.covariance import LedoitWolf
  from xgboost import XGBClassifier
  if kind=='MD':
   md=LedoitWolf().fit(sc.transform(runs[t][:115]))
   def score(x):return md.mahalanobis(x.reshape(-1,33)).reshape(-1,10).mean(1)
  else:
   m={'LR':LogisticRegression(max_iter=2000,class_weight='balanced',random_state=seed),'RF':RandomForestClassifier(n_estimators=300,class_weight='balanced',random_state=seed,n_jobs=1),'XGB':XGBClassifier(n_estimators=150,max_depth=4,learning_rate=.05,scale_pos_weight=float(weight),n_jobs=1,random_state=seed)}[kind]
   m.fit(x.reshape(len(x),-1),y)
   def score(x):
    a=x.reshape(len(x),-1)
    if kind=='LR':return m.decision_function(a)
    if kind=='RF':return m.predict_proba(a)[:,1]-.5
    return m.predict(a,output_margin=True)
 else:
  m=TemporalTransformer()
  if kind=='noPE':m.positional_encoding=torch.nn.Identity()
  def prep(x):
   if kind=='single':return x[:,-1:,:]
   if kind=='shuffle':
    # Same permutation for each paired evaluation of a given length.
    return x[np.arange(len(x))[:,None],np.random.default_rng(seed+len(x)).random(x.shape[:2]).argsort(1)]
   return x
  X,Y,V,H=map(torch.tensor,[prep(x),y,prep(v),h])
  opt=torch.optim.AdamW(m.parameters(),lr=.0001,weight_decay=.0001)
  loss=torch.nn.BCEWithLogitsLoss(pos_weight=torch.tensor(weight))
  best=float('inf')
  for e in range(1,101):
   m.train()
   for ix in torch.randperm(len(X)).split(64):
    opt.zero_grad();l=loss(m(X[ix]),Y[ix]);l.backward();opt.step()
   m.eval()
   with torch.no_grad():val=loss(m(V),H).item()
   if val<best:best=val;state=copy.deepcopy(m.state_dict());epoch=e
   if e-epoch>=10:break
  m.load_state_dict(state);m.eval()
  def score(x):
   with torch.no_grad():return m(torch.tensor(prep(x))).numpy()
  if kind=='TT' and seed==42:torch.save(state,key+'.pt')
 res=[];scores={}
 for n in ([57,115,230] if kind=='TT' else [230]):
  A,C=runs[t][:n//2],runs[t][n//2:n]
  for align in ([False] if kind=='MD' else [False,True]):
   delta=np.median(tr[s],0)-np.median(A,0) if align else 0
   c=score(w(C,delta))
   z=score(np.vstack([w(runs[t][230:],delta)]+[w(runs[i],delta) for i in test]))
   assert len(z)==1129
   scores[f'cal_{n}_{int(align)}']=c;scores[f'test_{n}_{int(align)}']=z
   for adaptive in ([True] if kind=='MD' else [False,True]):
    k=math.ceil((len(c)+1)*.95)
    q=np.sort(c)[k-1] if adaptive else 0.
    pred=z>q if adaptive else z>=0
    fp=int(pred[:912].sum());fn=int((~pred[912:]).sum())
    a=np.split(pred[912:],[58,110,163])
    res.append(dict(source=s,model=kind,seed=seed,best_epoch=epoch,budget=n,aligned=int(align),adaptive=int(adaptive),cutoff=q,cal_n=len(c),cal_fp=int((c>q if adaptive else c>=0).sum()),fp=fp,fn=fn,auc=roc_auc_score(np.arange(1129)>=912,z),**{f'missed_{i}':int((~b).sum()) for i,b in zip(test,a)}))
 pd.DataFrame(res).to_csv(out/(key+'.csv'),index=False)
 np.savez_compressed(out/(key+'.npz'),**scores)
 print(key,epoch,time.ctime(),flush=True)
if __name__=='__main__':
 import multiprocessing as mp
 jobs=[(s,'TT',i) for i in (42,123,7,99,2024) for s in [2,4]]+[(s,m,42) for m in ('single','shuffle','noPE','idle','charging') for s in [4,2] if s==4 or m not in ('idle','charging')]
 jobs=[(s,m,42) for s in [2,4] for m in ('LR','RF','XGB','MD')]+jobs
 with mp.get_context('fork').Pool(int(os.getenv('WORKERS','5'))) as pool:pool.starmap(run,jobs,chunksize=1)
