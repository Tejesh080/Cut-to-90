#!/usr/bin/env bash
# Downloads the Indian Nutrient Databank (INDB) used by scripts/build_indb.py into data/indb.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf data/indb
GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1 https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-.git data/indb
echo "INDB ready in data/indb. Now run: python3 scripts/build_indb.py data/indb public/foods.json"
