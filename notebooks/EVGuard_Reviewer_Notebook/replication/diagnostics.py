from run import *
import hashlib
from sklearn import __version__ as skver
from xgboost import __version__ as xver
print(torch.__version__,skver,xver,np.__version__,pd.__version__)
print(hashlib.sha256(Path(os.environ.get('EV_DATA','binary_dos_benign_with_runs.csv')).read_bytes()).hexdigest())

for s in [4]:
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

 E=runs[t][230:]
 if s==4:
  x=win(E);x=x[predict(x)>=0]
  total=np.zeros(33)
  for batch in torch.tensor(x).split(32):
   grad=torch.zeros_like(batch)
   for i in range(101):
    z=(batch*(i/100)).requires_grad_(True)
    g=torch.autograd.grad(model(z).sum(),z)[0]
    grad+=g*(.5 if i in (0,100) else 1)
   total+=(batch*grad/100).abs().sum((0,1)).numpy()
  pd.DataFrame({'feature':F,'mean_abs_IG':total/(len(x)*10),'windows':len(x)}).sort_values('mean_abs_IG',ascending=False).to_csv('reversed_ig.csv',index=False)
