"""Immutable production contract, independent of the working directory."""
from dataclasses import dataclass
from pathlib import Path

FEATURES = (
    "irq_softirq_exit", "kmem_kmem_cache_alloc", "net_netif_rx", "strex_pass_spec",
    "l1d_cache_wr", "instructions", "inst_retired", "dsb_spec", "br_pred",
    "st_spec", "inst_spec", "br_immed_spec", "l1d_cache_rd", "mem_access_rd",
    "cpu-cycles", "exc_taken", "bus_cycles", "raw_syscalls_sys_enter",
    "L1-icache-load-misses", "rc_ld_spec", "l1i_cache_refill", "exc_svc",
    "strex_fail_spec", "sched_sched_stat_runtime", "ttbr_write_retired",
    "node-loads", "l2d_cache_refill_rd", "l2d_cache_rd", "l1d_tlb_refill",
    "bus_access_rd", "dTLB-load-misses", "l1d_tlb_refill_rd", "br_mis_pred",
)
WINDOW_SIZE = 10
STRIDE = 1
THRESHOLD = 0.5
PARAMETER_COUNT = 69185
PROJECT_ROOT = Path(__file__).resolve().parents[3]


@dataclass(frozen=True)
class ArtifactPaths:
    root: Path = PROJECT_ROOT

    @property
    def config(self):
        return self.root / "deployment_artifacts/model_config.json"

    @property
    def medians(self):
        return self.root / "deployment_artifacts/training_medians.csv"

    @property
    def scaler(self):
        return self.root / "deployment_artifacts/standard_scaler.joblib"

    @property
    def verification(self):
        return self.root / "deployment_artifacts/verification.json"

    @property
    def checkpoint(self):
        return self.root / "notebooks/results/results/transformer_33_strict_best.pt"

    @property
    def predictions(self):
        return self.root / "notebooks/results/results/transformer_33_strict_FINAL_predictions.csv"

    @property
    def dataset(self):
        return self.root / "data/cleaned/binary_dos_benign_with_runs.csv"
