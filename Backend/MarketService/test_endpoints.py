#!/usr/bin/env python3

import argparse
import json
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path


RESET = "\033[0m"
GREEN = "\033[92m"
RED = "\033[91m"
YELLOW = "\033[93m"
CYAN = "\033[96m"

test_counts = {"passed": 0, "failed": 0}


def supports_color():
    return hasattr(sys.stdout, "isatty") and sys.stdout.isatty()


def color(text, value):
    return f"{value}{text}{RESET}" if supports_color() else text


def load_env(path):
    values = {}
    if not path.exists():
        return values

    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip()
    return values


def request(method, url, headers=None, payload=None, timeout=10):
    body = None
    request_headers = dict(headers or {})
    if payload is not None:
        body = json.dumps(payload).encode("utf-8")
        request_headers["Content-Type"] = "application/json"

    http_request = urllib.request.Request(
        url,
        data=body,
        headers=request_headers,
        method=method,
    )

    try:
        with urllib.request.urlopen(http_request, timeout=timeout) as response:
            raw = response.read()
            content_type = response.headers.get("Content-Type", "")
            return response.status, parse_body(raw, content_type)
    except urllib.error.HTTPError as error:
        raw = error.read()
        content_type = error.headers.get("Content-Type", "")
        return error.code, parse_body(raw, content_type)
    except urllib.error.URLError as error:
        return None, {"error": str(error.reason)}


def raw_request(method, url, raw_body, headers=None, timeout=10):
    request_headers = dict(headers or {})
    request_headers["Content-Type"] = "application/json"
    http_request = urllib.request.Request(
        url,
        data=raw_body.encode("utf-8"),
        headers=request_headers,
        method=method,
    )
    try:
        with urllib.request.urlopen(http_request, timeout=timeout) as response:
            raw = response.read()
            content_type = response.headers.get("Content-Type", "")
            return response.status, parse_body(raw, content_type)
    except urllib.error.HTTPError as error:
        raw = error.read()
        content_type = error.headers.get("Content-Type", "")
        return error.code, parse_body(raw, content_type)
    except urllib.error.URLError as error:
        return None, {"error": str(error.reason)}


def parse_body(raw, content_type):
    if not raw:
        return None

    text = raw.decode("utf-8", errors="replace")
    if "application/json" in content_type or text.startswith(("{", "[")):
        try:
            return json.loads(text)
        except json.JSONDecodeError:
            pass
    return text


def print_result(name, status, body, expected_status=None):
    if expected_status is not None:
        passed = status == expected_status
    else:
        passed = status is not None and 200 <= status < 400
    test_counts["passed" if passed else "failed"] += 1
    marker = color("PASS", GREEN) if passed else color("FAIL", RED)
    status_text = f"HTTP {status if status is not None else 'ERROR'}"
    print(f"{marker} {name}: {color(status_text, CYAN)}")
    print(json.dumps(body, indent=2, ensure_ascii=False))
    return passed


def print_summary(base_url):
    total = test_counts["passed"] + test_counts["failed"]
    if test_counts["failed"] == 0:
        headline = color("ALL TESTS PASSED", GREEN)
    else:
        headline = color("TEST SUITE FAILED", RED)
    print("\n" + "=" * 64)
    print(headline)
    print(f"Target: {base_url}")
    print(
        f"Passed: {color(str(test_counts['passed']), GREEN)}  "
        f"Failed: {color(str(test_counts['failed']), RED)}  "
        f"Total: {color(str(total), YELLOW)}"
    )
    print("=" * 64)
    return test_counts["failed"] == 0


def response_value(body, *keys):
    if not isinstance(body, dict):
        return None
    for key in keys:
        if key in body:
            return body[key]
    data = body.get("data")
    if isinstance(data, dict):
        for key in keys:
            if key in data:
                return data[key]
    return None


def main():
    service_dir = Path(__file__).resolve().parent

    env = load_env(service_dir / ".env")
    default_base_url = "http://" + env.get("APP_ADDRESS", "127.0.0.1:8081")

    parser = argparse.ArgumentParser(description="Smoke-test MarketService endpoints")
    parser.add_argument("--base-url", default=default_base_url)
    parser.add_argument("--full", action="store_true", help="Also create demo data and test mutation endpoints")
    args = parser.parse_args()

    gateway_secret = env.get("MARKET_GATEWAY_SECRET", "local-market-gateway-secret-32-characters-long")
    payment_secret = env.get("PAYMENT_SERVICE_SECRET", "local-payment-service-secret-32-characters-long")
    base_url = args.base_url.rstrip("/")

    recruiter_headers = {
        "Authorization": f"Bearer {gateway_secret}",
        "x-user-id": "test-recruiter",
        "x-user-role": "RECRUITER",
        "x-user-display-name": "Test Recruiter",
        "x-user-avatar-url": "",
        "x-user-bio": "Endpoint test recruiter",
        "x-user-skills": "Hiring,Testing",
    }
    worker_headers = {
        "Authorization": f"Bearer {gateway_secret}",
        "x-user-id": "test-worker",
        "x-user-role": "WORKER",
        "x-user-display-name": "Test Worker",
        "x-user-avatar-url": "",
        "x-user-bio": "Endpoint test worker",
        "x-user-skills": "Python,Testing",
    }

    print(f"Testing {base_url}")

    status, body = request("GET", f"{base_url}/health")
    print_result("health", status, body)

    status, body = request("GET", f"{base_url}/api/jobs?limit=10")
    print_result("list jobs", status, body)

    status, body = request("GET", f"{base_url}/api/jobs/not-found")
    print_result("get missing job", status, body, expected_status=404)

    status, body = request("GET", f"{base_url}/api/users/me/active-jobs?role=WORKING", worker_headers)
    print_result("active jobs: worker", status, body)

    status, body = request("GET", f"{base_url}/api/users/me/active-jobs?role=RECRUITING", recruiter_headers)
    print_result("active jobs: recruiter", status, body)

    status, body = request("GET", f"{base_url}/api/users/me/job-history?role=ALL", worker_headers)
    print_result("job history", status, body)

    status, body = request("GET", f"{base_url}/api/assignments/not-found", worker_headers)
    print_result("get missing assignment", status, body, expected_status=404)

    status, body = request(
        "GET",
        f"{base_url}/api/users/me/active-jobs?role=WORKING",
    )
    print_result("missing authentication", status, body, expected_status=401)

    status, body = request(
        "GET",
        f"{base_url}/api/jobs?min_pay=-1",
    )
    print_result("negative pay filter", status, body, expected_status=400)

    status, body = request(
        "GET",
        f"{base_url}/api/jobs?cursor=invalid-cursor",
    )
    print_result("invalid pagination cursor", status, body, expected_status=400)

    status, body = request(
        "GET",
        f"{base_url}/api/users/me/active-jobs?role=INVALID",
        worker_headers,
    )
    print_result("invalid active-job role", status, body, expected_status=400)

    status, body = raw_request(
        "POST",
        f"{base_url}/api/jobs",
        '{"title":',
        recruiter_headers,
    )
    print_result("malformed JSON", status, body, expected_status=400)

    status, body = request(
        "POST",
        f"{base_url}/api/jobs",
        worker_headers,
        {
            "title": "Invalid role job",
            "description": "This should be rejected.",
            "requirements": "None.",
            "skills": [],
            "duration": {"value": 1, "unit": "HOUR"},
            "pay_amount": 5000,
            "currency": "INR",
            "work_mode": "REMOTE",
            "location": None,
            "request_deadline": (
                datetime.now(timezone.utc) + timedelta(hours=1)
            ).isoformat().replace("+00:00", "Z"),
            "expires_at": (
                datetime.now(timezone.utc) + timedelta(hours=3)
            ).isoformat().replace("+00:00", "Z"),
            "slots": 1,
        },
    )
    print_result("wrong recruiter role", status, body, expected_status=403)

    status, body = request(
        "POST",
        f"{base_url}/api/jobs",
        recruiter_headers,
        {
            "title": "",
            "description": "",
            "requirements": "",
            "skills": [],
            "duration": {"value": 0, "unit": "HOUR"},
            "pay_amount": -1,
            "currency": "USD",
            "work_mode": "ON_SITE",
            "location": None,
            "request_deadline": (
                datetime.now(timezone.utc) - timedelta(hours=1)
            ).isoformat().replace("+00:00", "Z"),
            "expires_at": (
                datetime.now(timezone.utc) - timedelta(hours=2)
            ).isoformat().replace("+00:00", "Z"),
            "slots": 1,
        },
    )
    print_result("invalid job fields", status, body, expected_status=422)

    status, body = request(
        "POST",
        f"{base_url}/internal/payments/succeeded",
        {"x-payment-service-token": "wrong-token"},
        {
            "event_id": "evt-invalid",
            "payment_id": "pay-invalid",
            "selection_id": "sel-invalid",
            "amount": 1,
            "currency": "INR",
            "verified_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        },
    )
    print_result("invalid payment token", status, body, expected_status=401)

    status, body = request("GET", f"{base_url}/health")
    print_result("health after invalid requests", status, body)

    if not args.full:
        print("Read-only smoke checks complete. Use --full to test mutations.")
        return print_summary(base_url)

    now = datetime.now(timezone.utc)
    create_payload = {
        "title": "Endpoint test job",
        "description": "Temporary job created by the endpoint test script.",
        "requirements": "Basic endpoint testing.",
        "skills": ["Python", "Testing"],
        "duration": {"value": 1, "unit": "HOUR"},
        "pay_amount": 5000,
        "currency": "INR",
        "work_mode": "REMOTE",
        "location": None,
        "request_deadline": (now + timedelta(hours=1)).isoformat().replace("+00:00", "Z"),
        "expires_at": (now + timedelta(hours=3)).isoformat().replace("+00:00", "Z"),
        "slots": 1,
    }

    status, body = request("POST", f"{base_url}/api/jobs", recruiter_headers, create_payload)
    print_result("create job", status, body)

    job = response_value(body, "job")
    job_id = job.get("id") if isinstance(job, dict) else None
    if not job_id:
        print("Mutation checks stopped: job ID was not returned.")
        print_summary(base_url)
        return False

    status, body = request("GET", f"{base_url}/api/jobs/{job_id}", recruiter_headers)
    print_result("get created job", status, body)

    patch_payload = {"description": "Updated by the endpoint test script."}
    status, body = request("PATCH", f"{base_url}/api/jobs/{job_id}", recruiter_headers, patch_payload)
    print_result("update created job", status, body)

    request_payload = {"message": "I am interested in this endpoint test job."}
    status, body = request(
        "POST",
        f"{base_url}/api/jobs/{job_id}/requests",
        worker_headers,
        request_payload,
    )
    print_result("create worker request", status, body)

    request_value = response_value(body, "request")
    request_id = request_value.get("id") if isinstance(request_value, dict) else None
    status, body = request(
        "GET",
        f"{base_url}/api/jobs/{job_id}/requests?status=PENDING&limit=10",
        recruiter_headers,
    )
    print_result("list requests", status, body)

    if request_id:
        status, body = request(
            "POST",
            f"{base_url}/api/jobs/{job_id}/selections",
            recruiter_headers,
            {"request_id": request_id},
        )
        print_result("select worker", status, body)

        selection = response_value(body, "selection")
        selection_id = selection.get("id") if isinstance(selection, dict) else None
        if selection_id:
            payment_payload = {
                "event_id": f"evt-test-{selection_id}",
                "payment_id": f"pay-test-{selection_id}",
                "selection_id": selection_id,
                "amount": 5000,
                "currency": "INR",
                "verified_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            }
            status, body = request(
                "POST",
                f"{base_url}/internal/payments/succeeded",
                {"x-payment-service-token": payment_secret},
                payment_payload,
            )
            print_result("payment succeeded callback", status, body)

    status, body = request(
        "POST",
        f"{base_url}/api/jobs/{job_id}/close",
        recruiter_headers,
        {"reason": "Endpoint test cleanup"},
    )
    print_result("close confirmed job", status, body, expected_status=409)

    status, body = request("GET", f"{base_url}/health")
    print_result("health after mutation tests", status, body)
    return print_summary(base_url)


if __name__ == "__main__":
    try:
        sys.exit(0 if main() else 1)
    except KeyboardInterrupt:
        sys.exit(130)
