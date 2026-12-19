import run as r
import torch
import numpy as np
import pandas as pd
from sklearn.preprocessing import StandardScaler
def extra():
 f=r.F+['l2d_cache_refill']
 df=pd.read_csv(r.os.environ.get('EV_DATA','binary_dos_benign_with_runs.csv'),usecols=f+['run_id'])
 r.runs={int(i):np.log1p(q[f].to_numpy(float)) for i,q in df.groupby('run_id')}
 assert all(np.isfinite(x).all() for x in r.runs.values())
 def extended():
  model=original()
  model.input_projection=torch.nn.Linear(34,64)
  return model
 original=r.TemporalTransformer
 r.TemporalTransformer=extended
 for i in [2,4]:r.run(i,'extra34',42)
if __name__=='__main__':extra()
