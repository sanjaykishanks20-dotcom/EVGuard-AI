"""Rebuild numeric input from the public controller export, preserving the archived row order."""
import json,sys
import pandas as pd
import numpy as np
from pathlib import Path
import hashlib
cols=json.load(open('model_config.json'))['feature_names']+['l2d_cache_refill']
data=pd.read_csv(sys.argv[1],usecols=cols+['State','Scenario'],low_memory=False)
keys=pd.read_csv('row_map.csv')
assert len(data)==8474
x=data.iloc[keys.raw_row_id].reset_index(drop=True)
assert ((x.Scenario=='DoS').astype(int)==keys.target).all()
assert (x.State==keys.State).all()
v=x[cols].apply(pd.to_numeric)
checksum=hashlib.sha256(np.asarray(v,dtype='<f8').tobytes()).hexdigest()
assert checksum==Path('feature_hash.txt').read_text().strip(),checksum
pd.concat([v,keys],axis=1).to_csv('binary_dos_benign_with_runs.csv',index=False)
print('Verified ordered numeric feature matrix',checksum)
