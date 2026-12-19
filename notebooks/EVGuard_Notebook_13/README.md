# EVGuard Notebook 13

Extract the ZIP directly into your project notebooks directory. Keep the single EVGuard_Notebook_13 folder intact. Open 13_temporal_transformer_improvement.ipynb in VS Code with a Python 3.12 kernel. In a notebook cell, install %pip install -r requirements.txt if needed. Restart the kernel after installation. Run All with MODE='saved' to verify the included seed-42 scores. Results are also available in results/saved.

For CPU training install the packages in requirements-training.txt. MODE='refit' runs 16 fits. MODE='five_seeds' runs 80 fits. Start with WORKERS=1 for limited memory. The notebook launches train13.py using the selected Python interpreter. Run folders are timestamped. The archived score files stay untouched. The scripts save scores and metrics, with no changes to deployed weights. A new run may differ by software version or hardware.

The input file is the 3,167-row binary subset of the team's CICEVSE2024 controller B data. It contains the ordered 33 model features, four extra counters for ratios, the run identifier and target. Neither identifier nor label is a model input. Source https://www.unb.ca/cic/datasets/evse-dataset-2024.html

This is an exploratory analysis on previously inspected recordings. Avoid pushing the bundled data to a public repository without checking redistribution rights. For the paper keep prior experiments separate. The saved training environment used Python 3.12, PyTorch 2.6.0+cpu, scikit-learn 1.8.0, XGBoost 3.4.1, NumPy 2.3.5 and pandas 2.2.3.
