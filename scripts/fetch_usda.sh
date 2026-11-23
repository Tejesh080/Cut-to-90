#!/usr/bin/env bash
# Downloads the USDA FoodData Central source data used by scripts/build_foods.py.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p data/usda && cd data/usda
curl -fL -o sr.zip https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip
curl -fL -o fndds.zip https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_survey_food_csv_2024-10-31.zip
rm -rf sr_legacy fndds tmp && mkdir tmp
unzip -q sr.zip -d tmp && mv tmp/FoodData_Central_sr_legacy_food_csv_2018-04 sr_legacy
unzip -q fndds.zip -d tmp && mv tmp/FoodData_Central_survey_food_csv_2024-10-31 fndds
rm -rf tmp sr.zip fndds.zip
echo "USDA data ready in data/usda/. Now run: npm run data"
