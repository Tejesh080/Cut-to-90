#!/usr/bin/env python3
"""Build src/data/plan.json (the starter meal plan) from public/foods.json.

Each planned meal is a list of USDA ingredients with grams, so the app can show
full macro and micronutrient totals for it, and log it with one tap.

Usage: python3 scripts/build_plan.py public/foods.json src/data/plan.json
"""
import json
import sys

OATS, MILK, WHEY, BERRY, CHIA = "Oats, raw", "Milk, low fat (1%)", "Nutritional powder mix, whey based, NFS", "Berries, frozen", "Chia seeds"
CHICK = "Chicken breast, baked, broiled, or roasted, skin not eaten, from raw"
RICE, VEG, OIL = "Rice, white, cooked, no added fat", "Classic mixed vegetables, frozen, cooked, no added fat", "Olive oil"
GREEK, BANANA, ALMOND = "Yogurt, Greek, nonfat milk, plain", "Banana, raw", "Almonds, unsalted"
LENTIL, TUNA = "Lentils, from dried, no added fat", "Fish, tuna, canned"
FLOUR = "Wheat flour, whole-grain (Includes foods for USDA's Food Distribution Program)"
COS, CARROT, EGG, BREAD, APPLE = "Romaine lettuce, raw", "Carrots, raw", "Egg, whole, boiled or poached", "Bread, whole wheat", "Apple, raw"
TURKEY, WRAP, COTTAGE = "Turkey, ground", "Tortilla, whole wheat", "Cheese, cottage, low fat"
SALMON, POTATO, PB = "Fish, salmon, pink, canned, drained solids", "Potato, baked, peel eaten", "Peanut butter, smooth style, without salt"
TOFU, CHICKPEA = "Tofu, raw, firm, prepared with calcium sulfate", "Chickpeas, from canned, no added fat"
BEEF = "Beef, ground, 95% lean meat / 5% fat, crumbles, cooked, pan-browned"
BASA = "Fish, catfish, channel, wild, cooked, dry heat"  # basa is a pangasius catfish
ORANGE = "Orange, raw"
ML = 1.03  # grams per ml of milk


def slaw(g):
    return [(COS, round(g * 0.6)), (CARROT, round(g * 0.4))]


# [breakfast, lunch, snack, dinner] for Monday..Sunday: (name, shown text, [(ingredient, grams)])
PLAN = [
    [("Oats and whey bowl", "Oats 65 g dry, light milk 250 ml, whey 25 g, frozen berries 120 g, chia 10 g", [(OATS, 65), (MILK, 250 * ML), (WHEY, 25), (BERRY, 120), (CHIA, 10)]),
     ("Chicken rice bowl", "Chicken 150 g, cooked rice 270 g, frozen mixed veg 250 g, olive oil 8 g", [(CHICK, 150), (RICE, 270), (VEG, 250), (OIL, 8)]),
     ("Yoghurt and fruit", "0% Greek yoghurt 200 g, banana 120 g, almonds 20 g", [(GREEK, 200), (BANANA, 120), (ALMOND, 20)]),
     ("Red lentil dal, roti and tuna", "Cooked red lentil dal 180 g, tuna 90 g drained, 2 rotis (70 g dry flour), cos and carrot slaw 150 g", [(LENTIL, 180), (TUNA, 90), (FLOUR, 70)] + slaw(150))],
    [("Egg and chicken toast", "2 eggs, cooked chicken 75 g, wholemeal toast 100 g, apple 150 g", [(EGG, 100), (CHICK, 75), (BREAD, 100), (APPLE, 150)]),
     ("Turkey wrap", "Turkey mince 130 g, wholemeal wrap 110 g, cottage cheese 80 g, cos and carrot salad 200 g", [(TURKEY, 130), (WRAP, 110), (COTTAGE, 80)] + slaw(200)),
     ("Protein smoothie", "Whey 30 g, light milk 250 ml, banana 130 g, almonds 15 g", [(WHEY, 30), (MILK, 250 * ML), (BANANA, 130), (ALMOND, 15)]),
     ("Pink salmon and potatoes", "Canned pink salmon 165 g drained, baked potato 350 g, frozen mixed veg 300 g, olive oil 10 g", [(SALMON, 165), (POTATO, 350), (VEG, 300), (OIL, 10)])],
    [("Greek yoghurt oats", "0% Greek yoghurt 280 g, oats 65 g dry, frozen berries 100 g, peanut butter 10 g", [(GREEK, 280), (OATS, 65), (BERRY, 100), (PB, 10)]),
     ("Chicken dal and rice", "Chicken 120 g, red lentil dal 200 g, cooked rice 170 g, frozen mixed veg 150 g", [(CHICK, 120), (LENTIL, 200), (RICE, 170), (VEG, 150)]),
     ("Whey and fruit", "Whey 30 g, apple 180 g, almonds 20 g", [(WHEY, 30), (APPLE, 180), (ALMOND, 20)]),
     ("Tofu and chickpea wraps", "Firm tofu 160 g, chickpeas 100 g drained, wholemeal wrap 100 g, cos and carrot salad 200 g, 0% yoghurt 80 g", [(TOFU, 160), (CHICKPEA, 100), (WRAP, 100), (GREEK, 80)] + slaw(200))],
    [("Eggs and protein oats", "2 eggs, oats 70 g dry, whey 15 g, frozen berries 100 g, milk 200 ml", [(EGG, 100), (OATS, 70), (WHEY, 15), (BERRY, 100), (MILK, 200 * ML)]),
     ("Tuna rice salad", "Tuna 140 g drained, cooked rice 200 g, frozen mixed veg 250 g, olive oil 12 g", [(TUNA, 140), (RICE, 200), (VEG, 250), (OIL, 12)]),
     ("Greek yoghurt and banana", "0% Greek yoghurt 250 g, banana 150 g, chia 15 g, almonds 10 g", [(GREEK, 250), (BANANA, 150), (CHIA, 15), (ALMOND, 10)]),
     ("Chicken roti plate", "Chicken 120 g, 2 rotis (60 g dry flour), red lentil dal 140 g, frozen mixed veg 200 g", [(CHICK, 120), (FLOUR, 60), (LENTIL, 140), (VEG, 200)])],
    [("Protein overnight oats", "Oats 70 g dry, 0% Greek yoghurt 200 g, whey 20 g, frozen berries 150 g, chia 10 g", [(OATS, 70), (GREEK, 200), (WHEY, 20), (BERRY, 150), (CHIA, 10)]),
     ("Lean beef rice bowl", "Extra lean beef mince 120 g, cooked rice 200 g, frozen mixed veg 220 g, olive oil 8 g", [(BEEF, 120), (RICE, 200), (VEG, 220), (OIL, 8)]),
     ("Cottage cheese snack", "Low fat cottage cheese 220 g, apple 200 g, almonds 10 g", [(COTTAGE, 220), (APPLE, 200), (ALMOND, 10)]),
     ("Basa, potato and dal", "Basa 160 g cooked, potato 210 g, red lentil dal 190 g, cos and carrot salad 200 g, oil 8 g", [(BASA, 160), (POTATO, 210), (LENTIL, 190), (OIL, 8)] + slaw(200))],
    [("Egg and chicken wrap", "2 eggs, cooked chicken 80 g, wrap 90 g, cos and carrot slaw 120 g, orange 150 g", [(EGG, 100), (CHICK, 80), (WRAP, 90), (ORANGE, 150)] + slaw(120)),
     ("Chicken rice and veg", "Chicken 125 g, cooked rice 210 g, frozen mixed veg 250 g, olive oil 9 g", [(CHICK, 125), (RICE, 210), (VEG, 250), (OIL, 9)]),
     ("Whey yoghurt bowl", "Whey 25 g, 0% Greek yoghurt 180 g, banana 150 g, almonds 12 g", [(WHEY, 25), (GREEK, 180), (BANANA, 150), (ALMOND, 12)]),
     ("Chickpea and tofu roti", "Firm tofu 170 g, chickpeas 115 g drained, 2 rotis (70 g dry flour), cos and carrot salad 180 g", [(TOFU, 170), (CHICKPEA, 115), (FLOUR, 70)] + slaw(180))],
    [("Oats and eggs", "Oats 65 g dry, light milk 250 ml, 2 eggs, frozen berries 120 g, whey 15 g", [(OATS, 65), (MILK, 250 * ML), (EGG, 100), (BERRY, 120), (WHEY, 15)]),
     ("Pink salmon rice bowl", "Canned pink salmon 145 g drained, cooked rice 180 g, frozen mixed veg 250 g, oil 8 g", [(SALMON, 145), (RICE, 180), (VEG, 250), (OIL, 8)]),
     ("Cottage cheese and fruit", "Low fat cottage cheese 230 g, banana 130 g, almonds 15 g", [(COTTAGE, 230), (BANANA, 130), (ALMOND, 15)]),
     ("Chicken lentil roti", "Chicken 115 g, red lentil dal 180 g, 2 small rotis (55 g dry flour), cos and carrot salad 200 g", [(CHICK, 115), (LENTIL, 180), (FLOUR, 55)] + slaw(200))],
]


def sig(x):
    return float(f"{x:.4g}")


def main():
    src, dest = sys.argv[1:3]
    db = json.load(open(src, encoding="utf-8"))
    by_name = {}
    for f in db["f"]:
        by_name.setdefault(f[1], f)
    n = len(db["n"])
    out = []
    for day in PLAN:
        meals = []
        for name, text, parts in day:
            tot = [0.0] * n
            items = []
            for ing, g in parts:
                f = by_name.get(ing)
                if not f:
                    raise SystemExit(f"Not in foods.json: {ing}")
                items.append([f[0], round(g)])
                for j, v in enumerate(f[3]):
                    tot[j] += (v or 0) * g / 100
            meals.append({"name": name, "text": text, "items": items, "v": [sig(t) for t in tot]})
        out.append(meals)
    json.dump({"n": db["n"], "days": out}, open(dest, "w", encoding="utf-8"), separators=(",", ":"))
    for i, day in enumerate(out):
        print("Day", i + 1, "kcal", round(sum(m["v"][0] for m in day)), "protein", round(sum(m["v"][1] for m in day)))


if __name__ == "__main__":
    main()
