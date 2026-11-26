import { beforeEach, describe, expect, it } from 'vitest';
import { S, setState } from '../src/app';
import { defaultState, migrate, type Entry } from '../src/state';
import { logPlanMeal, logQuick, logTime, scaledPlanDay } from '../src/logic';
import { mealNutrients } from '../src/data/plan';
import { val } from '../src/nutrients';
import { applyDraft, clockOf, draftOf, itemsOf, scaleDraft, setGrams, setItem, setValue, stampOf } from '../src/entryedit';

const NV = (kcal: number, protein: number, carbs = 0, fat = 0) => [kcal, protein, carbs, fat, ...new Array<number>(25).fill(0)];
const food = (over: Partial<Entry> = {}): Entry => ({ id: 'e1', slot: 'b', name: 'Dal', fid: 172421, g: 100, v: NV(200, 10, 30, 4), t: stampOf('2026-11-26', '09:49'), ...over });

beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  setState(s);
});

describe('time of a logged food', () => {
  it('turns a date and a clock time into a timestamp and back', () => {
    const t = stampOf('2026-11-26', '09:49');
    const d = new Date(t);
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 10, 26, 9, 49]);
    expect(clockOf(t)).toBe('09:49');
    expect(clockOf(stampOf('2026-11-26', '23:05'))).toBe('23:05');
  });
  it('stamps food logged for today with the time now, and for another day with a usual time for that meal', () => {
    const now = stampOf('2026-11-26', '10:15');
    expect(logTime('2026-11-26', 'b', now)).toBe(now);
    expect(clockOf(logTime('2026-11-24', 'b', now))).toBe('08:00');
    expect(clockOf(logTime('2026-11-24', 'l', now))).toBe('13:00');
    expect(clockOf(logTime('2026-11-24', 's', now))).toBe('17:00');
    expect(clockOf(logTime('2026-11-24', 'd', now))).toBe('20:00');
    expect(new Date(logTime('2026-11-24', 'd', now)).getDate()).toBe(24);
  });
});

describe('editing a logged food', () => {
  it('starts from a copy, so nothing changes until it is saved', () => {
    const e = food();
    S.days['2026-11-26'] = { e: [e] };
    const d = draftOf('2026-11-26', e);
    expect(d).toMatchObject({ id: 'e1', from: '2026-11-26', date: '2026-11-26', time: '09:49', slot: 'b', name: 'Dal', g: 100 });
    setGrams(d, 150);
    d.name = 'Dal tadka';
    expect(e.g).toBe(100);
    expect(e.name).toBe('Dal');
    expect(val(e.v, 'kcal')).toBe(200);
  });
  it('scales every nutrient when the amount changes', () => {
    const d = draftOf('2026-11-26', food());
    setGrams(d, 150);
    expect(d.g).toBe(150);
    expect(val(d.v, 'kcal')).toBeCloseTo(300);
    expect(val(d.v, 'protein')).toBeCloseTo(15);
    setGrams(d, 0);
    expect(d.g).toBe(150);
  });
  it('scales a quick add, which has no grams, by servings', () => {
    const e = logQuick('2026-11-26', 'd', 'Dinner out', 800, 30, 90, 30);
    const d = draftOf('2026-11-26', e);
    scaleDraft(d, 0.5);
    expect(d.g).toBeNull();
    expect(d.serv).toBe(0.5);
    expect(val(d.v, 'kcal')).toBe(400);
    expect(d.v[10]).toBeNull();
  });
  it('lets calories and macros be typed over, never below zero', () => {
    const d = draftOf('2026-11-26', food());
    setValue(d, 'kcal', 260);
    setValue(d, 'protein', -5);
    expect(val(d.v, 'kcal')).toBe(260);
    expect(val(d.v, 'protein')).toBe(0);
    setGrams(d, 200);
    expect(val(d.v, 'kcal')).toBe(520);
  });
  it('saves the name, meal, amount and time on the same day', () => {
    const e = food();
    S.days['2026-11-26'] = { e: [e, food({ id: 'e2', t: stampOf('2026-11-26', '07:00') })] };
    const d = draftOf('2026-11-26', e);
    d.name = '  Dal tadka ';
    d.slot = 'l';
    d.time = '06:30';
    setGrams(d, 50);
    expect(applyDraft(d, '2026-11-26')).toBeNull();
    const saved = S.days['2026-11-26'].e.find((x) => x.id === 'e1')!;
    expect(saved).toMatchObject({ name: 'Dal tadka', slot: 'l', g: 50 });
    expect(val(saved.v, 'kcal')).toBe(100);
    expect(clockOf(saved.t)).toBe('06:30');
    expect(S.days['2026-11-26'].e.map((x) => x.id)).toEqual(['e1', 'e2']);
  });
  it('moves the food to another day when the date changes', () => {
    const e = food();
    S.days['2026-11-26'] = { e: [e] };
    const d = draftOf('2026-11-26', e);
    d.date = '2026-11-24';
    d.time = '21:10';
    expect(applyDraft(d, '2026-11-26')).toBeNull();
    expect(S.days['2026-11-26'].e).toHaveLength(0);
    const moved = S.days['2026-11-24'].e[0];
    expect(moved.id).toBe('e1');
    expect(new Date(moved.t).getDate()).toBe(24);
    expect(clockOf(moved.t)).toBe('21:10');
  });
  it('refuses a future day, a bad date and an empty name keeps the old one', () => {
    const e = food();
    S.days['2026-11-26'] = { e: [e] };
    const d = draftOf('2026-11-26', e);
    d.date = '2026-11-27';
    expect(applyDraft(d, '2026-11-26')).toMatch(/future/);
    d.date = 'soon';
    expect(applyDraft(d, '2026-11-26')).toMatch(/date/);
    d.date = '2024-01-01';
    expect(applyDraft(d, '2026-11-26')).toMatch(/last year/);
    d.date = '2026-11-26';
    d.name = '   ';
    expect(applyDraft(d, '2026-11-26')).toBeNull();
    expect(S.days['2026-11-26'].e[0].name).toBe('Dal');
  });
  it('says so when the food was deleted in the meantime', () => {
    const d = draftOf('2026-11-26', food());
    expect(applyDraft(d, '2026-11-26')).toMatch(/no longer/);
  });
});

describe('editing what was in a plan meal', () => {
  it('keeps the items of a plan meal when it is logged', () => {
    const e = logPlanMeal('2026-11-26', 'l', 0, 1);
    const plan = scaledPlanDay(0)[1];
    expect(e.items).toEqual(plan.items);
    expect(e.items).not.toBe(plan.items);
    expect(itemsOf(e)).toEqual(plan.items);
  });
  it('works the items back out for meals logged before items were kept, while the plan still matches', () => {
    const e = logPlanMeal('2026-11-26', 'l', 0, 1);
    delete e.items;
    expect(itemsOf(e)).toEqual(scaledPlanDay(0)[1].items);
    e.g = (e.g ?? 0) + 40;
    expect(itemsOf(e)).toBeUndefined();
    expect(itemsOf(food())).toBeUndefined();
  });
  it('recounts the meal when one item changes or is taken out', () => {
    const e = logPlanMeal('2026-11-26', 'l', 0, 1);
    const d = draftOf('2026-11-26', e);
    const before = d.items!.map(([id, g]): [number | string, number] => [id, g]);
    setItem(d, 0, before[0][1] + 50);
    expect(d.items![0][1]).toBe(before[0][1] + 50);
    expect(d.g).toBe(before.reduce((a, x) => a + x[1], 0) + 50);
    expect(d.v).toEqual(mealNutrients(d.items!));
    const n = d.items!.length;
    setItem(d, 1, 0);
    expect(d.items).toHaveLength(n - 1);
    expect(d.v).toEqual(mealNutrients(d.items!));
    expect(e.items).toEqual(before);
  });
  it('never removes the last item', () => {
    const e = logPlanMeal('2026-11-26', 'l', 0, 1);
    const d = draftOf('2026-11-26', e);
    while (d.items!.length > 1) setItem(d, 0, 0);
    setItem(d, 0, 0);
    expect(d.items).toHaveLength(1);
  });
  it('scales the whole meal to practical portions', () => {
    const e = logPlanMeal('2026-11-26', 'l', 0, 1);
    const d = draftOf('2026-11-26', e);
    const kcal = val(d.v, 'kcal');
    scaleDraft(d, 0.5);
    // Whole rotis and a 100 g floor for dal mean "half" is only roughly half.
    expect(val(d.v, 'kcal')).toBeGreaterThan(kcal * 0.35);
    expect(val(d.v, 'kcal')).toBeLessThan(kcal * 0.7);
    expect(d.v).toEqual(mealNutrients(d.items!));
    expect(d.g).toBe(d.items!.reduce((a, x) => a + x[1], 0));
  });
  it('saves the changed items with the meal', () => {
    const e = logPlanMeal('2026-11-26', 'l', 0, 1);
    const d = draftOf('2026-11-26', e);
    setItem(d, 0, 0);
    expect(applyDraft(d, '2026-11-26')).toBeNull();
    const saved = S.days['2026-11-26'].e[0];
    expect(saved.items).toEqual(d.items);
    expect(saved.v).toEqual(mealNutrients(d.items!));
  });
});

describe('old saves', () => {
  it('still load and edit meals logged before items and times could be changed', () => {
    const old = { v: 2, days: { '2026-11-20': { e: [{ id: 'o1', slot: 'd', name: 'Rajma chawal', fid: null, g: 400, v: NV(600, 25), plan: '2-3', t: 0 }] } } };
    setState(migrate(old));
    const e = S.days['2026-11-20'].e[0];
    const d = draftOf('2026-11-20', e);
    expect(d.items).toBeUndefined();
    setGrams(d, 200);
    expect(applyDraft(d, '2026-11-26')).toBeNull();
    expect(val(S.days['2026-11-20'].e[0].v, 'kcal')).toBe(300);
  });
});

describe('moving a whole meal in one go', () => {
  const T = '2026-11-26';
  const Y = '2026-11-25';
  const lunch = () => {
    S.days[Y] = {
      e: [
        food({ id: 'a', slot: 'l', name: 'Roti', t: stampOf(Y, '13:00') }),
        food({ id: 'b', slot: 'l', name: 'Dal tadka', t: stampOf(Y, '13:01') }),
        food({ id: 'c', slot: 'l', name: 'Raita', t: stampOf(Y, '13:02') }),
        food({ id: 'x', slot: 'd', name: 'Khichdi', t: stampOf(Y, '20:00') }),
      ],
    };
  };
  const names = (date: string, slot: string) => (S.days[date]?.e ?? []).filter((e) => e.slot === slot).map((e) => e.name);

  it('gives every food of the meal the new time and keeps their order', async () => {
    const { moveMeal } = await import('../src/entryedit');
    lunch();
    expect(moveMeal({ date: Y, slot: 'l' }, { date: Y, slot: 'l', time: '14:15' }, T)).toBe(3);
    const l = S.days[Y].e.filter((e) => e.slot === 'l');
    expect(l.map((e) => clockOf(e.t))).toEqual(['14:15', '14:15', '14:15']);
    expect(l.map((e) => e.name)).toEqual(['Roti', 'Dal tadka', 'Raita']);
    expect(names(Y, 'd')).toEqual(['Khichdi']); // other meals are left alone
  });
  it('moves the meal to another meal and day, each food keeping its own clock time when none is given', async () => {
    const { moveMeal } = await import('../src/entryedit');
    lunch();
    expect(moveMeal({ date: Y, slot: 'l' }, { date: T, slot: 'd' }, T)).toBe(3);
    expect(names(Y, 'l')).toEqual([]);
    expect(names(T, 'd')).toEqual(['Roti', 'Dal tadka', 'Raita']);
    expect(S.days[T].e.map((e) => clockOf(e.t))).toEqual(['13:00', '13:01', '13:02']);
    expect(new Date(S.days[T].e[0].t).getDate()).toBe(26);
  });
  it('joins the foods already in the meal it goes to', async () => {
    const { moveMeal } = await import('../src/entryedit');
    lunch();
    expect(moveMeal({ date: Y, slot: 'l' }, { date: Y, slot: 'd' }, T)).toBe(3);
    expect(names(Y, 'd')).toEqual(['Roti', 'Dal tadka', 'Raita', 'Khichdi']);
  });
  it('moves nothing and says why for a future day, a day too far back or an empty meal', async () => {
    const { moveMeal } = await import('../src/entryedit');
    lunch();
    expect(moveMeal({ date: Y, slot: 'l' }, { date: '2026-11-27', slot: 'l' }, T)).toBe("You can't log food for a future day");
    expect(moveMeal({ date: Y, slot: 'l' }, { date: '2024-01-01', slot: 'l' }, T)).toBe('Pick a day in the last year');
    expect(moveMeal({ date: Y, slot: 's' }, { date: T, slot: 's' }, T)).toBe('There is nothing in that meal to move');
    expect(names(Y, 'l')).toEqual(['Roti', 'Dal tadka', 'Raita']);
  });
});
