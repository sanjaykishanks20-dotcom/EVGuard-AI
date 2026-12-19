# EVGuard 13B | Window length comparison

Extract the whole folder beside Notebook 13. Open 13B_window_comparison.ipynb with Python 3.12 and Run All. The default saved mode uses the included scores and requires the packages in requirements.txt. The notebook also includes precomputed outputs. See results/saved/comparison.csv and five_minus_ten.csv.

Optional training requires requirements-training.txt. Change MODE to 'five_seeds' to retrain all 40 fits or 'refit' for the eight seed-42 fits. Keep WORKERS=1 on a laptop. CPU training can take several minutes. Refits save in new folders. The saved results were computed on CPU with torch 2.6.0+cpu, scikit-learn 1.8.0, XGBoost 3.4.1, NumPy 2.3.5 and pandas 2.2.3. Numerical differences are possible across machines.

The input is the 3,167-row binary subset of CICEVSE2024 controller B. Source https://www.unb.ca/cic/datasets/evse-dataset-2024.html
The shared input file also includes unused ratio counters from Notebook 13. Only the 33 listed features are fed to these models. Do not redistribute the data publicly without checking the source terms.

The comparison reuses Notebook 13 seed 42. The remaining four seeds were run after inspecting the first result. The same two recordings and four test attack runs are reused, so claims about other chargers require independent data. The code saves scores and metrics only. Existing model checkpoints are unchanged.
