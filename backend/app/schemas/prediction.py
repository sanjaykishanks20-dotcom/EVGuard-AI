"""Required telemetry fields with intentional numeric coercion in preprocessing."""
from typing import Annotated, Literal
from pydantic import Field
from app.schemas.base import StrictSchema

TelemetryValue = Annotated[
    int | float | str | None,
    Field(description="Raw host telemetry. Numeric strings are accepted. Null or non-numeric strings use the saved training median; unrecoverable non-finite values are rejected."),
]


class HostObservation(StrictSchema):
    """One host/kernel/HPC observation; all 33 fields must be present.

    No target labels, run IDs, network packet features or station claims.
    """
    irq_softirq_exit: TelemetryValue
    kmem_kmem_cache_alloc: TelemetryValue
    net_netif_rx: TelemetryValue
    strex_pass_spec: TelemetryValue
    l1d_cache_wr: TelemetryValue
    instructions: TelemetryValue
    inst_retired: TelemetryValue
    dsb_spec: TelemetryValue
    br_pred: TelemetryValue
    st_spec: TelemetryValue
    inst_spec: TelemetryValue
    br_immed_spec: TelemetryValue
    l1d_cache_rd: TelemetryValue
    mem_access_rd: TelemetryValue
    cpu_cycles: TelemetryValue = Field(alias="cpu-cycles")
    exc_taken: TelemetryValue
    bus_cycles: TelemetryValue
    raw_syscalls_sys_enter: TelemetryValue
    l1_icache_load_misses: TelemetryValue = Field(alias="L1-icache-load-misses")
    rc_ld_spec: TelemetryValue
    l1i_cache_refill: TelemetryValue
    exc_svc: TelemetryValue
    strex_fail_spec: TelemetryValue
    sched_sched_stat_runtime: TelemetryValue
    ttbr_write_retired: TelemetryValue
    node_loads: TelemetryValue = Field(alias="node-loads")
    l2d_cache_refill_rd: TelemetryValue
    l2d_cache_rd: TelemetryValue
    l1d_tlb_refill: TelemetryValue
    bus_access_rd: TelemetryValue
    dtlb_load_misses: TelemetryValue = Field(alias="dTLB-load-misses")
    l1d_tlb_refill_rd: TelemetryValue
    br_mis_pred: TelemetryValue


class PredictionRequest(StrictSchema):
    observations: Annotated[list[HostObservation], Field(
        min_length=10, max_length=10,
        description="Exactly 10 ordered host telemetry observations forming one temporal window. The caller must provide a continuous sequence from one source.",
    )]


class PredictionResponse(StrictSchema):
    prediction: Literal["Benign", "DoS"]
    prediction_code: Literal[0, 1]
    dos_probability: Annotated[float, Field(
        ge=0, le=1, description="Full sigmoid output of the binary DoS model; not a calibrated confidence score."
    )]
    threshold: Literal[0.5]
    window_size: Literal[10]
