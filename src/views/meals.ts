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
import { statBlock, statGrid } from './statblock';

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
  const intro = `${isAud ? 'A high-protein, budget week of meals.' : `${esc(dietLabel)} plan.`} Ideas, not rules.`;
  const about = isAud
    ? `Every meal is calculated from USDA FoodData Central using cooked or drained weights for meat, fish, rice and dal, and dry weights for oats and flour. Across the week that's ${fmt(Math.min(...kcals))} to ${fmt(Math.max(...kcals))} kcal and ${Math.round(Math.min(...prots))} to ${Math.round(Math.max(...prots))} g protein a day, against your target of ${fmt(S.targets.kcal)} kcal.`
    : `This week: ${fmt(Math.min(...kcals))} to ${fmt(Math.max(...kcals))} kcal and ${Math.round(Math.min(...prots))} to ${Math.round(Math.max(...prots))} g protein a day, sized for your ${fmt(S.targets.kcal)} kcal target.`;
  return `<section class="wrap"><div class="card row sb" style="padding:10px 16px">
  <span style="flex:1;min-width:0"><b>Show meal plan on Today</b></span><button class="switch" aria-label="Show meal plan on Today" data-act="plantoggle" aria-pressed="${S.prefs.plan}"><i></i></button></div>
  <p class="note" style="margin-top:6px">${intro}</p>
  <div class="sec"><h2>Meal ideas</h2></div>
  <div class="chips" role="group" aria-label="Day">${DAYS.map((n, i) => `<button class="chip" data-act="mday" data-k="${i}" aria-pressed="${i === day}">${i === dow ? 'Today' : n}</button>`).join('')}</div>
  <div class="card">${statGrid([statBlock(fmt(val(tot, 'kcal')), 'kcal', 'calories'), statBlock(String(Math.round(val(tot, 'protein'))), 'g', 'protein'), statBlock(String(Math.round(val(tot, 'fibre'))), 'g', 'fibre'), statBlock(fmt(val(tot, 'sodium')), 'mg', 'sodium')])}</div>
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
    <div class="mn"><b>${fmt(val(m.v, 'kcal'))}<span class="sbu"> kcal</span></b><small class="mp">${Math.round(val(m.v, 'protein'))} g protein</small></div><p>${esc(m.text)}</p>
    ${foot}</div>`;
    })
    .join('')}</div>
  ${microCard(tot, false, 'Vitamins and minerals', nutrientGaps(plan))}
  <div class="sec"><h2>Prep</h2></div>
  ${prepCard(d)}
  <div class="sec"><h2>Good to know</h2></div>
  <details class="card"><summary>About these numbers</summary>
  <p>${about}</p>
  <p class="note">General meal ideas, not medical advice. Talk to a doctor or dietitian if you have a medical condition, or if hunger or tiredness gets severe.</p></details></section>`;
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
    toast(`Removed from today's ${SLOT_NAME[hit.e.slot].toLowerCase()}`);
  },
});
