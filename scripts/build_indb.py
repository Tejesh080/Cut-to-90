#!/usr/bin/env python3
"""Merge Indian recipes from the Indian Nutrient Databank (INDB) into public/foods.json.

Usage:
  bash scripts/fetch_indb.sh                         # downloads INDB into data/indb
  python3 scripts/build_indb.py data/indb public/foods.json

Source: Vijayakumar A, Dubasi HB, Awasthi A, Jaacks LM. Development of an Indian Food Composition Database.
Curr Dev Nutr 2024;8(7):103790. https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-
The article is CC BY 4.0; the data repository has no licence file, so written permission is needed before
public release (tracked in docs/superpowers/specs/2026-11-24-india-launch-design.md).

Rows are appended as [id, name, "i", [per-100 g values], [[portion, grams]], tags]. tags: "n" non-veg, "e" egg,
"v" veg, with "j" added for veg dishes without onion, garlic, root vegetables, mushroom or honey (Jain).
Running it again replaces earlier INDB rows, so it is safe to repeat.

Dishes are left out when their numbers are not plausible: deep-fried dishes where the recipe counts all the
frying oil (fat over 30 g per 100 g), dishes whose energy differs from protein, carbs, fat and fibre by more than
25%, and other dishes over 40 g fat per 100 g that are not dressings, butters or nut dishes.
"""
import json
import re
import sys
from pathlib import Path

import openpyxl

# App nutrient key -> INDB columns to add (with a multiplier). Missing keys stay null (no data).
MAP = {
    "kcal": [("energy_kcal", 1)], "protein": [("protein_g", 1)], "carbs": [("carb_g", 1)], "fat": [("fat_g", 1)],
    "satfat": [("sfa_mg", 0.001)], "fibre": [("fibre_g", 1)], "sodium": [("sodium_mg", 1)],
    "potassium": [("potassium_mg", 1)], "calcium": [("calcium_mg", 1)], "iron": [("iron_mg", 1)],
    "magnesium": [("magnesium_mg", 1)], "zinc": [("zinc_mg", 1)], "phosphorus": [("phosphorus_mg", 1)],
    "selenium": [("selenium_ug", 1)],
    # INDB gives retinol and total carotenoids separately. Not all carotenoids become vitamin A, so this uses
    # a conservative 24:1 conversion for the carotenoid part.
    "vitA": [("vita_ug", 1), ("carotenoids_ug", 1 / 24)],
    "vitC": [("vitc_mg", 1)], "vitD": [("vitd2_ug", 1), ("vitd3_ug", 1)], "vitE": [("vite_mg", 1)],
    "vitK": [("vitk1_ug", 1), ("vitk2_ug", 1)], "thiamin": [("vitb1_mg", 1)], "riboflavin": [("vitb2_mg", 1)],
    "niacin": [("vitb3_mg", 1)], "vitB6": [("vitb6_mg", 1)], "folate": [("folate_ug", 1)],
    "cholesterol": [("cholesterol_mg", 1)],
}

NONVEG = re.compile(r"chicken|mutton|lamb|beef|pork|\bham\b|bacon|salami|sausage|gelatin|mackerel|pomfret|rohu|prawn|shrimp|\bfish|crab|tuna|salmon|sardine|meat", re.I)
EGG = re.compile(r"\begg\b|\beggs\b|mayonnaise", re.I)
NOT_JAIN = re.compile(r"onion|garlic|potato|carrot|radish|beet ?root|ginger, fresh|ginger juice|\byam\b|colocasia|turnip|shallot|mushroom|honey|stock cube|brinjal|baingan|eggplant|vangi", re.I)
LEGIT_FAT = re.compile(r"dressing|mayonnaise|butter|ghee|chikki|peanut|almond|cashew|sesame", re.I)


def rd(x):
    if x is None:
        return None
    if x == 0:
        return 0
    return float(f"{x:.3g}")


def rows(path):
    wb = openpyxl.load_workbook(path, read_only=True)
    it = wb.worksheets[0].iter_rows(values_only=True)
    head = next(it)
    return [dict(zip(head, r)) for r in it]


def tags_for(ingredients):
    text = " | ".join(ingredients)
    if NONVEG.search(text):
        return "n"
    if EGG.search(text):
        return "e"
    return "v" if NOT_JAIN.search(text) else "vj"


def main():
    if len(sys.argv) != 3:
        print(__doc__)
        sys.exit(1)
    src, dest = Path(sys.argv[1]), Path(sys.argv[2])
    data = json.loads(dest.read_text(encoding="utf-8"))
    keys = data["n"]

    ingredients, fried = {}, set()
    for r in rows(src / "recipes.xlsx"):
        code = r["recipe_code"]
        ingredients.setdefault(code, []).append(str(r["food_name"] or ""))
        note = " ".join(str(r[k] or "") for k in ("ingredient_name_org", "amount_org", "unit_org")).lower()
        if "fry" in note:
            fried.add(code)

    out, dropped = [], {"fried": 0, "energy": 0, "fat": 0}
    for r in rows(src / "INDB.xlsx"):
        code, name = r["food_code"], re.sub(r"\s+", " ", str(r["food_name"])).strip()
        e, p, c, f, fb = (r.get(k) or 0 for k in ("energy_kcal", "protein_g", "carb_g", "fat_g", "fibre_g"))
        if e > 20 and abs(p * 4 + c * 4 + f * 9 + fb * 2 - e) / e > 0.25:
            dropped["energy"] += 1
            continue
        if code in fried and f > 30:
            dropped["fried"] += 1
            continue
        if f > 40 and not LEGIT_FAT.search(name):
            dropped["fat"] += 1
            continue

        vals = []
        for k in keys:
            cols = MAP.get(k)
            if not cols:
                vals.append(None)
                continue
            got = [r.get(col) for col, _ in cols]
            vals.append(None if all(g is None for g in got) else rd(sum((g or 0) * m for g, (_, m) in zip(got, cols))))

        portions = []
        unit, per = (r.get("servings_unit") or "").strip(), r.get("unit_serving_energy_kcal")
        if unit and per and e:
            grams = round(per / e * 100)
            if 5 <= grams <= 1500:
                portions.append([f"1 {unit}", grams])
        out.append([f"i-{code}", name, "i", vals, portions, tags_for(ingredients.get(code, []))])

    data["f"] = [f for f in data["f"] if f[2] != "i"] + out
    dest.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    print(f"INDB: added {len(out)} Indian dishes, left out {sum(dropped.values())} ({dropped}). {len(data['f'])} foods -> {dest}")


if __name__ == "__main__":
    main()
