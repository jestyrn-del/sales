"""Validate example data only. Requires Python 3."""
import json
from decimal import Decimal
from pathlib import Path

data = json.loads(Path(__file__).with_name("fixture.json").read_text())
c = data["cable"]
checks = {
    "total": data["quantity"] * data["unitKopecks"] == data["totalKopecks"] == 190000,
    "stock": data["stock"] - data["quantity"] == data["remaining"] == 8,
    "bulk": sum(data["bulk"].values()) == 4000,
    "step": Decimal(c["quantity"]) % Decimal(c["step"]) == 0,
    "invalid": Decimal(c["invalid"]) % Decimal(c["step"]) != 0,
    "cable": Decimal(c["quantity"]) * c["unitKopecks"] == 30000,
}
for name, passed in checks.items():
    if not passed:
        raise ValueError(name)
print("Fixture arithmetic OK:", len(checks))
