#!/bin/bash
set -e
pnpm install --frozen-lockfile
# Python dependencies for the Django API, then its development schema.
cd artifacts/api-server
uv pip install -q --python "$(command -v python)" -r pyproject.toml --group dev
DEBUG=True python manage.py migrate --noinput
