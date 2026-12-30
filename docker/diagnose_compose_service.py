#!/usr/bin/env python3
"""Print recent Compose service logs with sensitive environment values redacted."""

import json
import subprocess
import sys


COMPOSE_COMMAND = [
    "docker",
    "compose",
    "-f",
    "compose.yaml",
    "-f",
    "docker-compose.prod.yml",
]
SENSITIVE_NAME_PARTS = ("PASSWORD", "SECRET", "TOKEN", "KEY", "_URL")


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit("Usage: diagnose_compose_service.py SERVICE")

    service = sys.argv[1]
    config = subprocess.run(
        [*COMPOSE_COMMAND, "config", "--format", "json"],
        check=False,
        capture_output=True,
        text=True,
    )
    if config.returncode:
        raise SystemExit(
            "Unable to resolve Compose configuration for redacted service logs."
        )

    compose_config = json.loads(config.stdout)
    environment = compose_config["services"][service].get("environment", {})
    sensitive_values = sorted(
        {
            value
            for name, value in environment.items()
            if isinstance(value, str)
            and value
            and len(value) >= 4
            and any(part in name.upper() for part in SENSITIVE_NAME_PARTS)
        },
        key=len,
        reverse=True,
    )

    logs = subprocess.run(
        [*COMPOSE_COMMAND, "logs", "--no-color", "--tail=80", service],
        check=False,
        capture_output=True,
        text=True,
    )
    output = logs.stdout + logs.stderr
    for value in sensitive_values:
        output = output.replace(value, "[REDACTED]")

    if output:
        sys.stdout.write(output)
    if logs.returncode:
        raise SystemExit(f"Docker Compose logs failed with exit status {logs.returncode}.")


if __name__ == "__main__":
    main()
