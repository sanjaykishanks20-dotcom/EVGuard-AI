"""Within-run architecture transcribed from notebook 07, code cell 9."""
import math
import torch
from torch import nn


class PositionalEncoding(nn.Module):
    def __init__(self):
        super().__init__()
        position = torch.arange(100, dtype=torch.float32).unsqueeze(1)
        div = torch.exp(torch.arange(0, 64, 2, dtype=torch.float32) * (-math.log(10000.0) / 64))
        pe = torch.zeros(100, 64, dtype=torch.float32)
        pe[:, 0::2] = torch.sin(position * div)
        pe[:, 1::2] = torch.cos(position * div)
        self.register_buffer("pe", pe.unsqueeze(0))

    def forward(self, x):
        return x + self.pe[:, :x.size(1)]


class MulticlassTemporalTransformer(nn.Module):
    def __init__(self):
        super().__init__()
        self.input_projection = nn.Linear(96, 64)
        self.positional_encoding = PositionalEncoding()
        layer = nn.TransformerEncoderLayer(d_model=64, nhead=4, dim_feedforward=128,
                                           dropout=.3, activation="gelu", batch_first=True)
        self.transformer = nn.TransformerEncoder(layer, num_layers=2)
        self.dropout = nn.Dropout(.3)
        self.classifier = nn.Linear(64, 4)

    def forward(self, x):
        x = self.transformer(self.positional_encoding(self.input_projection(x)))
        return self.classifier(self.dropout(x.mean(dim=1)))
