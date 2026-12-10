import { S, act, render, save, toast, view } from '../app';
import { activePlan, findEntry, logPlanMeal, peekDay, planDayFor, removeEntry, scaledPlanDay } from '../logic';
import { planSubtitle } from '../data/plan';
import { DIETS, add, dietOf, nutrientGaps, val, zero } from '../nutrients';
import { SLOTS, SLOT_NAME, type Entry } from '../state';
import { DAYS, esc, fmt, today } from '../util';
import { checkSvg, prepCard, thumb } from './today';
import { microCard } from './micro';
import { logged } from '../feedback';
import { haptic } from '../native';
import { flashLater } from '../motion';

let day = -1;

/**
 * What the card for meal `i` of plan day `pd` offers on day `d`. On that day's own plan day, the food logged from it
 * (to change or undo instead of logging it twice). On another plan day, whether the meal already sits in that slot,
 * so the button says "Log again".
 */
export function mealLogState(d: string, pd: number, i: number): { e?: Entry; again: boolean } {
  const es = (peekDay(d)?.e ?? []).filter((x) => x.plan === `${pd}-${i}`);
  if (pd === planDayFor(d)) {
    const e = es[es.length - 1];
    return e ? { e, again: false } : { again: false };
  }
  return { again: es.some((x) => x.slot === SLOTS[i]) };
}

export function vMeals() {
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
  const intro = `${isAud ? 'A high-protein, budget week of meals.' : `${esc(dietLabel)} Indian meal plan.`} Suggestions, not rules. Log what you actually eat.`;
  const about = isAud
    ? `Every meal is calculated from USDA FoodData Central using cooked or drained weights for meat, fish, rice and dal, and dry weights for oats and flour. Across the week that's ${fmt(Math.min(...kcals))} to ${fmt(Math.max(...kcals))} kcal and ${Math.round(Math.min(...prots))} to ${Math.round(Math.max(...prots))} g protein a day, against your target of ${fmt(S.targets.kcal)} kcal.`
    : `Every meal is calculated from the Indian Nutrient Databank (INDB), the Indian Food Composition Tables (IFCT 2017) and USDA FoodData Central, with portions scaled to practical servings for your ${fmt(S.targets.kcal)} kcal daily target. Across the week that gives ${fmt(Math.min(...kcals))} to ${fmt(Math.max(...kcals))} kcal and ${Math.round(Math.min(...prots))} to ${Math.round(Math.max(...prots))} g protein a day.`;
  return `<section class="wrap"><div class="card row sb" style="padding:10px 16px">
  <span style="flex:1;min-width:0"><b>Suggest on Today</b><br><small>Log it, swap it or hide it on Today</small></span><button class="switch" aria-label="Suggest meals on Today" data-act="plantoggle" aria-pressed="${S.prefs.plan}"><i></i></button></div>
  <p class="note" style="margin-top:6px">${intro}</p>
  <div class="chips" role="group" aria-label="Day">${DAYS.map((n, i) => `<button class="chip" data-act="mday" data-k="${i}" aria-pressed="${i === day}">${i === dow ? 'Today' : n}</button>`).join('')}</div>
  <div class="card mstats"><div><b class="num">${fmt(val(tot, 'kcal'))}</b><small>kcal</small></div><div><b class="num">${Math.round(val(tot, 'protein'))}<span>g</span></b><small>protein</small></div><div><b class="num">${Math.round(val(tot, 'fibre'))}<span>g</span></b><small>fibre</small></div><div><b class="num">${fmt(val(tot, 'sodium'))}<span>mg</span></b><small>sodium</small></div></div>
  <div class="slots">${plan
    .map((m, i) => {
      const slot = SLOTS[i],
        low = SLOT_NAME[slot].toLowerCase(),
        st = mealLogState(d, day, i);
      // Logged today already: say so, with the food one tap from being changed or taken off again.
      const foot = st.e
        ? `<div class="macts"><span class="mpro">${checkSvg}Logged</span><button class="link" data-act="entry" data-k="${esc(st.e.id)}">Change<span class="sr"> today's ${low}</span></button><button class="link" data-act="munlog" data-k="${esc(st.e.id)}">Remove<span class="sr"> it from today's ${low}</span></button></div>`
        : `<div><button class="ghost sm" data-act="mlog" data-k="${i}">${st.again ? 'Log again' : 'Log to today'}<span class="sr">: ${low}, ${esc(m.name)}</span></button></div>`;
      return `<div class="meal" data-slot="${slot}"><div class="mt">${thumb(SLOTS[i])}<div><small>${SLOT_NAME[slot]}</small><br><b>${esc(m.name)}</b></div></div>
    <div class="mn"><b>${Math.round(val(m.v, 'protein'))} g</b><br><small>${fmt(val(m.v, 'kcal'))} kcal</small></div><p>${esc(m.text)}</p>
    ${foot}</div>`;
    })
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
    const i = +k,
      slot = SLOTS[i],
      m = scaledPlanDay(day)[i];
    if (!slot || !m) return;
    logged(today(), () => logPlanMeal(today(), slot, day, i), `${m.name} logged to today's ${SLOT_NAME[slot].toLowerCase()}`);
    save();
    render(true);
    flashLater(() => [document.querySelector(`#view .meal[data-slot="${slot}"]`)]);
  },
  munlog(k) {
    const hit = findEntry(k);
    if (!hit) return;
    removeEntry(k);
    haptic('tap');
    save();
    render(true);
    toast(`Taken off today's ${SLOT_NAME[hit.e.slot].toLowerCase()}`);
  },
});
