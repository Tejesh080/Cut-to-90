import { S, act, render, save, toast, view } from '../app';
import { activePlan, logPlanMeal, planDayFor, scaledPlanDay } from '../logic';
import { planSubtitle } from '../data/plan';
import { DIETS, add, dietOf, nutrientGaps, val, zero } from '../nutrients';
import { SLOTS, SLOT_NAME } from '../state';
import { DAYS, esc, fmt, today } from '../util';
import { prepCard, thumb } from './today';
import { microCard } from './micro';
import { logged } from '../feedback';

let day = -1;

function vMeals() {
  const d = today(),
    dow = planDayFor(d);
  if (day < 0) day = dow;
  const diet = dietOf(S.profile ?? {});
  const isAud = S.prefs.currency === 'AUD';
  const week = activePlan().map((_meals, di) => scaledPlanDay(di));
  const plan = week[day];
  const tot = plan.reduce((a, m) => add(a, m.v), zero());
  const kcals = week.map((p) => p.reduce((a, m) => a + val(m.v, 'kcal'), 0));
  const prots = week.map((p) => p.reduce((a, m) => a + val(m.v, 'protein'), 0));
  const dietLabel = DIETS.find((x) => x.v === diet)?.label ?? 'Non-veg';
  const intro = isAud
    ? 'A high-protein, budget week of meals. These are suggestions, not rules: log what you actually eat from Today, swap any meal for another, or turn suggestions off.'
    : `${esc(dietLabel)} Indian meal plan, scaled to ${fmt(S.targets.kcal)} kcal a day. These are suggestions, not rules: log what you actually eat from Today, swap any meal for another, or turn suggestions off.`;
  const about = isAud
    ? `Every meal is calculated from USDA FoodData Central using cooked or drained weights for meat, fish, rice and dal, and dry weights for oats and flour. Across the week that's ${fmt(Math.min(...kcals))} to ${fmt(Math.max(...kcals))} kcal and ${Math.round(Math.min(...prots))} to ${Math.round(Math.max(...prots))} g protein a day, against your target of ${fmt(S.targets.kcal)} kcal.`
    : `Every meal is calculated from the Indian Nutrient Databank (INDB), the Indian Food Composition Tables (IFCT 2017) and USDA FoodData Central, with portions scaled to practical servings for your ${fmt(S.targets.kcal)} kcal daily target. Across the week that gives ${fmt(Math.min(...kcals))} to ${fmt(Math.max(...kcals))} kcal and ${Math.round(Math.min(...prots))} to ${Math.round(Math.max(...prots))} g protein a day.`;
  return `<section class="wrap"><div class="card row sb" style="padding:10px 16px">
  <span><b>Suggest on Today</b><br><small>Tick off, swap or ignore</small></span><button class="switch" aria-label="Suggest meals on Today" data-act="plantoggle" aria-pressed="${S.prefs.plan}"><i></i></button></div>
  <p class="note" style="margin-top:6px">${intro}</p>
  <div class="chips" role="group" aria-label="Day">${DAYS.map((n, i) => `<button class="chip" data-act="mday" data-k="${i}" aria-pressed="${i === day}">${i === dow ? 'Today' : n}</button>`).join('')}</div>
  <div class="card mstats"><div><b class="num">${fmt(val(tot, 'kcal'))}</b><small>kcal</small></div><div><b class="num">${Math.round(val(tot, 'protein'))}<span>g</span></b><small>protein</small></div><div><b class="num">${Math.round(val(tot, 'fibre'))}<span>g</span></b><small>fibre</small></div><div><b class="num">${fmt(val(tot, 'sodium'))}<span>mg</span></b><small>sodium</small></div></div>
  <div class="slots">${plan
    .map(
      (m, i) => `<div class="meal"><div class="mt">${thumb(SLOTS[i])}<div><small>${SLOT_NAME[SLOTS[i]]}</small><br><b>${esc(m.name)}</b></div></div>
    <div class="mn"><b>${Math.round(val(m.v, 'protein'))} g</b><br><small>${fmt(val(m.v, 'kcal'))} kcal</small></div><p>${esc(m.text)}</p>
    <div><button class="ghost sm" data-act="mlog" data-k="${i}">Log to today</button></div></div>`,
    )
    .join('')}</div>
  ${microCard(tot, false, 'Vitamins and minerals for this day', nutrientGaps(plan))}
  ${prepCard(d)}
  <div class="card" style="margin-top:16px"><h3>About these numbers</h3>
  <p>${about}</p>
  <p class="note">This is a general meal template, not medical or dietetic advice. Check pack labels, and talk to a doctor or dietitian if hunger gets severe, your training suffers, or you have a medical condition.</p></div></section>`;
}
view('meals', vMeals, undefined, () => ({ sub: planSubtitle(S.targets.kcal, S.prefs.currency), title: 'Meal plan' }));

act({
  mday(k) {
    day = +k;
    render(true);
  },
  plantoggle() {
    S.prefs.plan = !S.prefs.plan;
    save();
    render(true);
    toast(S.prefs.plan ? 'Plan suggestions on' : 'Plan suggestions off. Just log what you eat.');
  },
  mlog(k) {
    const i = +k;
    const m = scaledPlanDay(day)[i];
    logged(today(), () => logPlanMeal(today(), SLOTS[i], day, i), `${m.name} logged to today's ${SLOT_NAME[SLOTS[i]].toLowerCase()}`);
    save();
  },
});
