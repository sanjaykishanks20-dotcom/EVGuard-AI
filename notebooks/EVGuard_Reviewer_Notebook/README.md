# EVGuard reviewer experiments

Extract the entire ZIP to its own folder. Open 12_reviewer_requested_experiments.ipynb in VS Code or Jupyter, using that folder as the notebook working directory. Select a Python 3.12 kernel. For saved-score mode install numpy, pandas, matplotlib and ipykernel in the selected environment.

Run All with RUN_REFIT=False. The notebook was executed in saved-score mode, all ten code cells passed. It checks 186 rule evaluations from the 28 archived score sets. Graphs and CSVs are written to reviewer_notebook_results. E5 uses the saved stress-test data, and historical metrics are transcribed records.

For optional full training, the notebook uses the included project data/raw/EVSE-B-HPC-Kernel-Events-Combined.csv (8,474 rows), or a copy in this folder if used standalone; install the dependencies stated in the notebook and set RUN_REFIT=True. See replication/version.txt for recorded versions. This runs the archived fit routine serially and writes to an isolated temporary directory. Full retraining was not performed in this notebook verification pass. Exact numerical agreement on different systems is not guaranteed.

Store the notebook and its supporting files together. Do not replace the original operational checkpoint, earlier notebooks or original experiment outputs. E7 and E8 require additional physical recordings.
