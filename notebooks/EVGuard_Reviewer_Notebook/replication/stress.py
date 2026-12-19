from run import *
import hashlib
from sklearn import __version__ as skver
from xgboost import __version__ as xver
print(torch.__version__,skver,xver,np.__version__,pd.__version__)
print(hashlib.sha256(Path(os.environ.get('EV_DATA','binary_dos_benign_with_runs.csv')).read_bytes()).hexdigest())
stats=[]
for s in [4,2]:
 t=6-s
 model=TemporalTransformer()
 model.load_state_dict(torch.load(f'{s}_TT_42.pt',map_location='cpu',weights_only=True))
 model.eval()
 tr={i:v[:int(.8*len(v))] for i,v in runs.items() if i>12 or i==s}
 sc=StandardScaler().fit(np.vstack(list(tr.values())))
 def win(v,offset=0):
  return np.lib.stride_tricks.sliding_window_view(sc.transform(v+offset).astype('float32'),10,axis=0).transpose(0,2,1).copy()
 @torch.no_grad()
 def predict(X):return model(torch.tensor(X)).numpy()
 clean=runs[t][:230].copy()
 E=runs[t][230:]
 attacks=runs[14][-12:]
 for rate in [0,1,2,5,10]:
  for block in ['A','C']:
   m=round(115*rate/100)
   q=clean.copy()
   if m:q[(0 if block=='A' else 115)+np.linspace(0,114,m,dtype=int)]=attacks[:m]
   offset=np.median(tr[s],0)-np.median(q[:115],0)
   C=predict(win(q[115:],offset))
   Z=predict(np.vstack([win(x,offset) for x in [E]+[runs[i] for i in test]]))
   if not rate:assert np.allclose(Z,np.load(out/f'{s}_TT_42.npz')['test_230_1'],atol=1e-5)
   tau=np.sort(C)[101]
   stats.append([s,block,rate,m,np.linalg.norm(offset),tau,(Z[:912]>tau).sum(),(Z[912:]<=tau).sum()])
 pd.DataFrame(stats,columns=['source','block','nominal_pct','replaced','offset_norm','cutoff','fp','fn']).to_csv('development_stress.csv',index=False)
