from typing import Literal
from app.schemas.base import StrictSchema


class ModelResponse(StrictSchema):
    status: Literal["ready"]
    model_name: str
    task: Literal["binary_host_level_dos_detection"]
    classes: tuple[Literal["Benign"], Literal["DoS"]]
    num_features: Literal[33]
    window_size: Literal[10]
    stride: Literal[1]
    threshold: Literal[0.5]
    parameters: Literal[69185]
    device: Literal["cpu"]
