"""Exploratory comparisons using archived controller B observations."""
import json, math, copy
from pathlib import Path
import numpy as np
import pandas as pd
import torch
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import roc_auc_score
from model13 import TemporalTransformer

ROOT = Path(__file__).resolve().parent
F = json.loads((ROOT/'features.json').read_text())
DATA = pd.read_csv(ROOT/'controller_B.csv')
ATTACKS = [6,7,10,12]
SEEDS = [42,123,7,99,2024]
VARIANTS = ['original','noise','relative','hybrid','window5','dropout15','RF','XGB']
torch.set_num_threads(1)

def features(kind):
    d = DATA
    base = d[F].to_numpy(float)
    ins = d.instructions.to_numpy(float)
    other = d[['context-switches','cpu-migrations','L1-dcache-load-misses','dTLB-load-misses','cache-misses']].to_numpy(float)
    ratios = np.column_stack([ins/np.maximum(1,d['cpu-cycles'].to_numpy(float)),
        other*np.array([1e6,1e6,1e3,1e3,1e3])/np.maximum(1,ins[:,None])])
    x = ratios if kind=='relative' else np.column_stack([base,ratios]) if kind=='hybrid' else base
    assert len(x)==3167 and np.isfinite(x).all() and x.min()>=0
    return np.log1p(x)

def fit(source,kind,seed,dest,epochs=100):
    assert source in [2,4] and kind in VARIANTS
    np.random.seed(seed)
    torch.manual_seed(seed)
    dest=Path(dest)
    dest.mkdir(exist_ok=True,parents=True)
    target=6-source
    data=features(kind)
    runs={i:data[g.index] for i,g in DATA.groupby('run_id')}
    for i,g in DATA.groupby('run_id'):
        assert (g.target==int(i not in [2,4])).all()
    ids=[source]+[i for i in runs if i>12]
    assert set(ids).isdisjoint([target]+ATTACKS)
    tr={i:runs[i][:int(.8*len(runs[i]))] for i in ids}
    va={i:runs[i][len(tr[i]):] for i in ids}
    sc=StandardScaler().fit(np.vstack(list(tr.values())))
    width=5 if kind=='window5' else 10
    def windows(x,offset=0):
        scaled=sc.transform(x+offset).astype('float32')
        # The shorter variant uses only the last five observations of each matched window.
        return np.lib.stride_tricks.sliding_window_view(scaled,10,axis=0).transpose(0,2,1)[:,-width:].copy()
    def batch(q):
        return np.vstack([windows(v) for v in q.values()]),np.concatenate([np.full(len(v)-9,i!=source,dtype='float32') for i,v in q.items()])
    x,y=batch(tr)
    v,h=batch(va)
    assert (len(x),len(v))==(1307,258)
    weight=(len(y)-y.sum())/y.sum()
    epoch=0
    params=None
    if kind in ['RF','XGB']:
        if kind=='RF':
            from sklearn.ensemble import RandomForestClassifier
            model=RandomForestClassifier(n_estimators=300,class_weight='balanced',random_state=seed,n_jobs=1)
        else:
            from xgboost import XGBClassifier
            model=XGBClassifier(n_estimators=150,max_depth=4,learning_rate=.05,scale_pos_weight=float(weight),random_state=seed,n_jobs=1)
        model.fit(x.reshape(len(x),-1),y)
        def score(a):
            flat=a.reshape(len(a),-1)
            return model.predict_proba(flat)[:,1]-.5 if kind=='RF' else model.predict(flat,output_margin=True)
    else:
        model=TemporalTransformer(x.shape[-1],.15 if kind=='dropout15' else .3)
        params=sum(p.numel() for p in model.parameters())
        X,Y,V,H=map(torch.tensor,[x,y,v,h])
        opt=torch.optim.AdamW(model.parameters(),lr=1e-4,weight_decay=1e-4)
        loss=torch.nn.BCEWithLogitsLoss(pos_weight=torch.tensor(weight))
        best=float('inf')
        for e in range(1,epochs+1):
            model.train()
            for ix in torch.randperm(len(X)).split(64):
                a=X[ix]
                if kind=='noise':
                    a=a+.05*torch.randn_like(a)
                opt.zero_grad()
                l=loss(model(a),Y[ix])
                l.backward()
                opt.step()
            model.eval()
            with torch.no_grad():
                val=loss(model(V),H).item()
            if val<best:
                best,epoch,state=val,e,copy.deepcopy(model.state_dict())
            if e-epoch>=10:
                break
        model.load_state_dict(state)
        model.eval()
        @torch.no_grad()
        def score(a):
            return model(torch.tensor(a)).numpy()
    results=[]
    saved={}
    key=f'{source}_{kind}_{seed}'
    for align in [0,1]:
        offset=np.median(tr[source],axis=0)-np.median(runs[target][:115],axis=0) if align else 0
        c=score(windows(runs[target][115:230],offset))
        z=score(np.vstack([windows(runs[target][230:],offset)]+[windows(runs[i],offset) for i in ATTACKS]))
        assert (len(c),len(z))==(106,1129) and np.isfinite(c).all() and np.isfinite(z).all()
        saved[f'cal_{align}'],saved[f'test_{align}']=c,z
        for adaptive in [0,1]:
            cutoff=float(np.sort(c)[math.ceil(.95*(len(c)+1))-1]) if adaptive else 0.
            pred=z>cutoff if adaptive else z>=0
            fp=int(pred[:912].sum())
            fn=int((~pred[912:]).sum())
            tp=217-fn
            results.append(dict(source=source,direction='Charging to idle' if source==2 else 'Idle to charging',
             variant=kind,seed=seed,features=x.shape[2],window=width,parameters=params,best_epoch=epoch,
             rule=['Fixed','Adaptive','Aligned','Both'][2*align+adaptive],cutoff=cutoff,fp=fp,fn=fn,
             fpr=fp/912,fnr=fn/217,accuracy=1-(fp+fn)/1129,balanced_accuracy=1-(fp/912+fn/217)/2,
             f1=2*tp/(2*tp+fp+fn),auc=roc_auc_score(np.arange(1129)>=912,z)))
    np.savez_compressed(dest/(key+'.npz'),**saved)
    pd.DataFrame(results).to_csv(dest/(key+'.csv'),index=False)
    print('Completed',key,flush=True)
