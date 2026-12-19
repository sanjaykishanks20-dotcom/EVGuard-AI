# EVGuard research notebooks

Open notebooks 01–11 directly from this folder in VS Code. Use the notebook's own directory as its working directory. They contain historical research outputs; running old training cells may overwrite results or require the original software environment. Keep a backup before retraining.

| Notebook | Purpose |
|---|---|
| 01_dataset_audit | Dataset inspection |
| 02_clean_dataset | Cleaning, preparation and earlier model experiments |
| 04_final_model_analysis | Model analysis |
| 05_dashboard_preparation | Deployment preparation |
| 06_multiclass_final_experiments | Multiclass experiments |
| 07_multiclass_80_20_comparison | Within-run multiclass comparison |
| 08_final_phase_xai_robustness | Explainability and robustness |
| 09_model_comparison_and_novelty | Model comparison and experiment inventory |
| 10_rigorous_transformer_evaluation | Strict evaluation and generalization |
| 11_cross_dataset_evaluation | Cross-dataset experiments |
| EVGuard_Reviewer_Notebook/12_reviewer_requested_experiments.ipynb | Reviewer experiments |
| EVGuard_Notebook_13/13_temporal_transformer_improvement.ipynb | Exploratory improvement experiments |
| EVGuard_13B/13B_window_comparison.ipynb | Window-length comparison |

The three newer notebooks have self-contained supporting folders with local scripts, dependencies, archived scores and outputs. Open each package's README for instructions. Default saved-score mode does not retrain or update the deployed model. The missing number 03 is intentional: no Notebook 03 was provided in the source ZIP.

Shared datasets are in ../data and older saved results are in results/. The frozen production detector still uses 33 inputs, window length 10 and threshold 0.5. Newer experiments are separate research evidence.
