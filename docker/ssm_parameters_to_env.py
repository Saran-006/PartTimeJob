#!/usr/bin/env python3
"""Write SSM GetParametersByPath JSON to a restrictive Compose dotenv file."""

import json
import os
import re
import sys
import tempfile
from pathlib import Path


REQUIRED_KEYS = (
    "AUTH_DB_URL",
    "AUTH_DB_USERNAME",
    "AUTH_DB_PASSWORD",
    "JWT_SECRET",
    "CHAT_DB_URL",
    "CHAT_DB_USERNAME",
    "CHAT_DB_PASSWORD",
    "CHAT_INTERNAL_TOKEN",
    "MARKET_DATABASE_URL",
    "MARKET_GATEWAY_SECRET",
    "PAYMENT_DATABASE_URL",
    "PAYMENT_DB_USERNAME",
    "PAYMENT_DB_PASSWORD",
    "PAYMENT_SERVICE_SECRET",
    "PAYMENT_FRONTEND_URL",
    "PAYMENT_FRONTEND_ORIGINS",
)


def quote_compose_value(value: str) -> str:
    if "\n" in value or "\r" in value:
        raise ValueError("Multiline environment values are not supported.")
    return "'" + value.replace("'", "\\'") + "'"


def main() -> None:
    if len(sys.argv) != 4:
        raise SystemExit(
            "Usage: ssm_parameters_to_env.py RESPONSE_JSON DESTINATION PREFIX"
        )

    response_path = Path(sys.argv[1])
    destination = Path(sys.argv[2])
    prefix = sys.argv[3].rstrip("/")
    response = json.loads(response_path.read_text(encoding="utf-8"))

    values: dict[str, str] = {}
    for parameter in response.get("Parameters", []):
        name = parameter.get("Name", "")
        if not name.startswith(prefix + "/"):
            raise SystemExit("SSM returned a parameter outside the configured prefix.")
        key = name[len(prefix) + 1 :]
        if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", key):
            raise SystemExit("SSM returned an invalid environment variable name.")
        values[key] = parameter.get("Value", "")

    missing = [key for key in REQUIRED_KEYS if not values.get(key)]
    if missing:
        raise SystemExit(
            "SSM is missing required deployment parameters: " + ", ".join(missing)
        )

    output = Path(destination)
    output.parent.mkdir(parents=True, exist_ok=True)
    descriptor, temporary_name = tempfile.mkstemp(
        prefix=".env.", dir=output.parent, text=True
    )
    try:
        os.chmod(temporary_name, 0o600)
        with os.fdopen(descriptor, "w", encoding="utf-8", newline="\n") as env_file:
            for key in sorted(values):
                env_file.write(f"{key}={quote_compose_value(values[key])}\n")
        os.replace(temporary_name, output)
        os.chmod(output, 0o600)
    finally:
        if os.path.exists(temporary_name):
            os.unlink(temporary_name)


if __name__ == "__main__":
    main()
