#!/usr/bin/env python3
"""Sync selected GitHub Actions environment values to SSM SecureString parameters."""

import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path


ENV_KEYS = (
    "AUTH_DB_URL",
    "AUTH_DB_USERNAME",
    "AUTH_DB_PASSWORD",
    "JWT_SECRET",
    "AUTH_SERVER_ADDRESS",
    "AUTH_SERVER_PORT",
    "AUTH_GRPC_PORT",
    "AUTH_SQL_INIT_MODE",
    "CHAT_DB_URL",
    "CHAT_DB_USERNAME",
    "CHAT_DB_PASSWORD",
    "CHAT_INTERNAL_TOKEN",
    "CHAT_GATEWAY_GRPC_ADDRESS",
    "CHAT_SERVER_ADDRESS",
    "CHAT_SERVER_PORT",
    "CHAT_GRPC_PORT",
    "CHAT_REPORT_ADMIN_USER_IDS",
    "CHAT_SQL_INIT_MODE",
    "MARKET_DATABASE_URL",
    "MARKET_GATEWAY_SECRET",
    "MARKET_GATEWAY_GRPC_ADDRESS",
    "MARKET_APP_ADDRESS",
    "MARKET_GRPC_ADDRESS",
    "MARKET_HTTP_PORT",
    "MARKET_GRPC_PORT",
    "MARKET_RUST_LOG",
    "PAYMENT_DATABASE_URL",
    "PAYMENT_DB_USERNAME",
    "PAYMENT_DB_PASSWORD",
    "PAYMENT_SERVICE_SECRET",
    "PAYMENT_GATEWAY_GRPC_ADDRESS",
    "PAYMENT_GRPC_PORT",
    "PAYMENT_PORT",
    "PAYMENT_SERVER_ADDRESS",
    "PAYMENT_CHECKOUT_BASE_URL",
    "PAYMENT_FRONTEND_URL",
    "PAYMENT_FRONTEND_ORIGINS",
    "STRIPE_SECRET_KEY",
    "STRIPE_WEBHOOK_SECRET",
    "PAYMENT_SQL_INIT_MODE",
    "FRONTEND_REACT_APP_API_HOST",
    "AUTH_SERVICE_UPSTREAM",
    "MARKET_SERVICE_UPSTREAM",
    "PAYMENT_SERVICE_UPSTREAM",
    "CHAT_SERVICE_UPSTREAM",
    "AUTH_GRPC_UPSTREAM",
    "MARKET_GRPC_UPSTREAM",
    "PAYMENT_GRPC_UPSTREAM",
    "CHAT_GRPC_UPSTREAM",
)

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

PARAMETER_VALUE_LIMIT_BYTES = 4096


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit("Usage: sync_github_env_to_ssm.py PARAMETER_PREFIX")

    prefix = sys.argv[1].rstrip("/")
    if not re.fullmatch(r"/[A-Za-z0-9_.\-/]+", prefix):
        raise SystemExit("SSM parameter prefix must be an absolute path.")

    missing = [key for key in REQUIRED_KEYS if not os.environ.get(key)]
    if missing:
        raise SystemExit(
            "Missing required GitHub Actions environment values: "
            + ", ".join(missing)
        )

    for key in ENV_KEYS:
        value = os.environ.get(key, "")
        if len(value.encode("utf-8")) > PARAMETER_VALUE_LIMIT_BYTES:
            raise SystemExit(f"{key} exceeds the 4 KiB SSM standard parameter limit.")

    stored = 0
    removed = 0
    for key in ENV_KEYS:
        value = os.environ.get(key, "")
        parameter_name = f"{prefix}/{key}"
        if not value:
            result = subprocess.run(
                ["aws", "ssm", "delete-parameter", "--name", parameter_name],
                check=False,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.PIPE,
                text=True,
            )
            if result.returncode and "ParameterNotFound" not in result.stderr:
                raise SystemExit(
                    f"AWS SSM DeleteParameter failed for {parameter_name}: "
                    f"{result.stderr.strip()}"
                )
            removed += 1
            continue

        with tempfile.NamedTemporaryFile() as value_file:
            value_file.write(value.encode("utf-8"))
            value_file.flush()
            try:
                subprocess.run(
                    [
                        "aws",
                        "ssm",
                        "put-parameter",
                        "--name",
                        parameter_name,
                        "--type",
                        "SecureString",
                        "--overwrite",
                        "--value",
                        f"file://{Path(value_file.name).as_posix()}",
                        "--output",
                        "json",
                    ],
                    check=True,
                    stdout=subprocess.DEVNULL,
                )
            except subprocess.CalledProcessError:
                raise SystemExit(
                    f"AWS SSM PutParameter failed for {parameter_name}; "
                    "check the AWS CLI error and the role's ssm:PutParameter "
                    "permission for this parameter path."
                ) from None
        stored += 1

    print(
        f"Updated {stored} encrypted deployment parameters and removed {removed} "
        "parameters with empty GitHub values."
    )


if __name__ == "__main__":
    main()
