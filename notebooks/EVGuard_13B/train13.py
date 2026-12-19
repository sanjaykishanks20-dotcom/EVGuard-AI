from experiments13 import fit, VARIANTS, SEEDS
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
import argparse

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--output',type=Path,required=True)
    p.add_argument('--workers',type=int,default=1)
    p.add_argument('--five-seeds',action='store_true')
    args=p.parse_args()
    args.output.mkdir(parents=True,exist_ok=False)
    jobs=[(s,k,r,args.output) for r in (SEEDS if args.five_seeds else [42]) for k in VARIANTS for s in [2,4]]
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        tasks=[pool.submit(fit,*j) for j in jobs]
        for t in tasks:
            t.result()
