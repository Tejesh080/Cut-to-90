#!/usr/bin/env python3
"""Build public/foods.json from USDA FoodData Central CSV downloads.

Usage:
  python3 scripts/build_foods.py <sr_legacy_csv_dir> <fndds_survey_csv_dir> public/foods.json

Sources (public domain, CC0):
  SR Legacy (2018-04):  https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip
  FNDDS survey (2024-10-31): https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_survey_food_csv_2024-10-31.zip

Output (compact JSON):
  {"v": 1, "n": [nutrient keys], "f": [[fdc_id, name, src, [per-100 g values], [[portion, grams], ...]], ...]}
  src is "s" (SR Legacy), "f" (FNDDS) or "r" (home recipe computed from USDA ingredients). A null value means USDA has no figure for that nutrient.
"""
import csv
import json
import math
import sys
from pathlib import Path

# key, FDC nutrient id
NUTRIENTS = [
    ("kcal", 1008), ("protein", 1003), ("carbs", 1005), ("fat", 1004), ("satfat", 1258),
    ("sugar", 2000), ("fibre", 1079), ("sodium", 1093), ("potassium", 1092), ("calcium", 1087),
    ("iron", 1089), ("magnesium", 1090), ("zinc", 1095), ("phosphorus", 1091), ("selenium", 1103),
    ("vitA", 1106), ("vitC", 1162), ("vitD", 1114), ("vitE", 1109), ("vitK", 1185),
    ("thiamin", 1165), ("riboflavin", 1166), ("niacin", 1167), ("vitB6", 1175), ("folate", 1190),
    ("vitB12", 1178), ("cholesterol", 1253), ("epa", 1278), ("dha", 1272),
]
NID = {nid: i for i, (_, nid) in enumerate(NUTRIENTS)}

SR_SKIP_CATEGORIES = {"3", "21", "25", "26", "27"}  # baby, fast food, restaurant, branded, QC
SKIP_WORDS = ("infant formula", "baby food", "milk, human", "babyfood", "toddler formula")
MAX_PORTIONS = 4


def rd(x):
    """Round to 3 significant figures, keep it compact."""
    if x is None:
        return None
    if x == 0:
        return 0
    d = 3 - int(math.floor(math.log10(abs(x)))) - 1
    v = round(x, max(d, 0))
    return int(v) if float(v).is_integer() else v


def read(path):
    with open(path, newline="", encoding="utf-8") as fh:
        yield from csv.DictReader(fh)


def load(dirpath, src):
    d = Path(dirpath)
    foods = {}
    for r in read(d / "food.csv"):
        name = r["description"].strip()
        low = name.lower()
        if src == "s" and r["food_category_id"] in SR_SKIP_CATEGORIES:
            continue
        if src == "f":
            try:
                cat = int(r["food_category_id"] or 0)
            except ValueError:
                cat = 0
            if 9000 <= cat < 9800:  # WWEIA baby foods, formula, human milk
                continue
        if any(w in low for w in SKIP_WORDS):
            continue
        foods[r["fdc_id"]] = {"name": name, "vals": [None] * len(NUTRIENTS), "portions": []}
    # FNDDS food_nutrient.csv stores the legacy nutrient number (e.g. 203) instead of the FDC id (1003).
    nbr_to_id = {}
    for r in read(d / "nutrient.csv"):
        try:
            nbr, nid = int(float(r["nutrient_nbr"])), int(r["id"])
            if nid in NID or nbr not in nbr_to_id:  # several ids can share a number; prefer ours
                nbr_to_id[nbr] = nid
        except (ValueError, KeyError):
            pass
    for r in read(d / "food_nutrient.csv"):
        f = foods.get(r["fdc_id"])
        if not f:
            continue
        raw = int(float(r["nutrient_id"]))
        i = NID.get(nbr_to_id.get(raw, -1)) if src == "f" else NID.get(raw)
        if i is None or r["amount"] == "":
            continue
        f["vals"][i] = float(r["amount"])
    for r in read(d / "food_portion.csv"):
        f = foods.get(r["fdc_id"])
        if not f:
            continue
        try:
            g = float(r["gram_weight"] or 0)
        except ValueError:
            continue
        if g <= 0:
            continue
        if src == "s":
            amt = r["amount"] or "1"
            try:
                amt = f"{float(amt):g}"
            except ValueError:
                pass
            label = f"{amt} {r['modifier']}".strip()
        else:
            label = r["portion_description"].strip()
            if not label or label.lower().startswith(("quantity not specified", "guideline amount")):
                continue
        label = label[:40]
        if any(p[0] == label for p in f["portions"]):
            continue
        f["portions"].append([label, rd(g)])
    out = []
    for fid, f in foods.items():
        v = f["vals"]
        if v[0] is None or v[1] is None:  # need kcal and protein at minimum
            continue
        out.append([int(fid), f["name"], src, [rd(x) for x in v], f["portions"][:MAX_PORTIONS]])
    return out


# Home-style dishes USDA doesn't list, computed from USDA ingredients (grams per batch).
# Each: (name, [(ingredient name, grams)], [(portion label, grams)], yield factor)
WATER = "__water__"
RECIPES = [
    ("Rajma (kidney bean curry), home style", [("Kidney beans, from canned, no added fat", 400), ("Onions, raw", 100), ("Tomatoes, raw", 150), ("Canola oil", 15), ("Garlic, raw", 8), ("Ginger root, raw", 8), ("Spices, chili powder", 2), ("Spices, turmeric, ground", 1), ("Spices, cumin seed", 2), (WATER, 100)], [("1 bowl", 250), ("1 cup", 240)], 1.0),
    ("Chole (chickpea curry), home style", [("Chickpeas, from canned, no added fat", 400), ("Onions, raw", 100), ("Tomatoes, raw", 150), ("Canola oil", 15), ("Garlic, raw", 8), ("Ginger root, raw", 8), ("Spices, chili powder", 2), ("Spices, turmeric, ground", 1), ("Spices, cumin seed", 2), (WATER, 100)], [("1 bowl", 250), ("1 cup", 240)], 1.0),
    ("Poha, home style", [("Rice, white, long-grain, regular, raw, enriched", 60), ("Potato, boiled, NFS", 60), ("Onions, raw", 40), ("Peanuts, roasted, unsalted", 15), ("Green peas, frozen, cooked, no added fat", 30), ("Canola oil", 8), ("Spices, turmeric, ground", 1), (WATER, 80)], [("1 plate", 200)], 1.0),
    ("Khichdi (rice and lentil), home style", [("Rice, white, cooked, no added fat", 200), ("Lentils, from dried, no added fat", 200), ("Ghee, clarified butter", 10), ("Onions, raw", 20), ("Spices, turmeric, ground", 1), ("Spices, cumin seed", 1)], [("1 bowl", 250)], 1.0),
    ("Tandoori chicken, home style", [("Chicken thigh, baked, broiled, or roasted, skin not eaten, from raw", 400), ("Yogurt, whole milk, plain", 60), ("Canola oil", 10), ("Garlic, raw", 5), ("Ginger root, raw", 5), ("Spices, chili powder", 3), ("Spices, turmeric, ground", 1), ("Spices, cumin seed", 1)], [("1 serve", 150), ("1 leg piece", 120)], 0.9),
    ("Butter chicken, home style", [("Chicken thigh, baked, broiled, or roasted, skin not eaten, from raw", 400), ("Tomatoes, raw", 200), ("Butter, NFS", 30), ("Cream, heavy", 60), ("Onions, raw", 60), ("Garlic, raw", 8), ("Ginger root, raw", 8), ("Sugar, white, granulated or lump", 5), ("Spices, chili powder", 2), ("Spices, turmeric, ground", 1), ("Spices, cumin seed", 1)], [("1 bowl", 250), ("1 cup", 240)], 1.0),
    ("Egg bhurji, home style", [("Egg, whole, raw", 200), ("Onions, raw", 50), ("Tomatoes, raw", 60), ("Canola oil", 10), ("Spices, turmeric, ground", 1)], [("1 plate (2 eggs)", 160)], 0.9),
    ("Aloo sabzi (potato curry), home style", [("Potato, boiled, NFS", 300), ("Onions, raw", 50), ("Tomatoes, raw", 80), ("Canola oil", 15), ("Spices, turmeric, ground", 1), ("Spices, cumin seed", 2)], [("1 bowl", 200)], 1.0),
    ("Raita (cucumber yoghurt)", [("Yogurt, whole milk, plain", 200), ("Cucumber, raw", 80), ("Spices, cumin seed", 1)], [("1 bowl", 140)], 1.0),
    ("Masala chai with milk and sugar", [("Tea, hot, leaf, black", 150), ("Milk, whole", 100), ("Sugar, white, granulated or lump", 8)], [("1 cup", 250)], 1.0),
    ("Lassi, sweet", [("Yogurt, whole milk, plain", 200), ("Milk, whole", 50), ("Sugar, white, granulated or lump", 20)], [("1 glass", 270)], 1.0),
    ("Mango lassi", [("Yogurt, whole milk, plain", 150), ("Mango, raw", 100), ("Milk, whole", 50), ("Sugar, white, granulated or lump", 10)], [("1 glass", 300)], 1.0),
]


def recipes(foods):
    by_name = {}
    for f in foods:  # FNDDS first, so it wins on duplicate names
        by_name.setdefault(f[1], f)
    out = []
    for i, (name, parts, portions, yf) in enumerate(RECIPES):
        tot = [0.0] * len(NUTRIENTS)
        weight = 0.0
        for ing, g in parts:
            weight += g
            if ing == WATER:
                continue
            f = by_name.get(ing)
            if not f:
                raise SystemExit(f"Recipe '{name}': ingredient not found: {ing}")
            for j, v in enumerate(f[3]):
                tot[j] += (v or 0) * g / 100
        cooked = weight * yf
        out.append([9000000 + i, name, "r", [rd(t * 100 / cooked) for t in tot], [[l, g] for l, g in portions]])
    return out


def main():
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    sr, fndds, dest = sys.argv[1:]
    foods = load(fndds, "f") + load(sr, "s")
    foods += recipes(foods)
    foods.sort(key=lambda r: (r[2] != "f", r[1].lower()))
    data = {"v": 1, "n": [k for k, _ in NUTRIENTS], "f": foods}
    Path(dest).write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    print(f"{len(foods)} foods -> {dest} ({Path(dest).stat().st_size / 1e6:.2f} MB)")


if __name__ == "__main__":
    main()
