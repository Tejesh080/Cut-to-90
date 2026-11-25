import { act, openSheet, sheetView } from '../app';
import { aiReady } from '../ai';
import { haptic } from '../native';
import { openAi } from './ai';
import { slotNow } from './today';

// Cut to 90 Pro: what it adds and what it costs. Billing is not live yet, so the button says so; once Play
// Billing exists it starts the purchase, and demo builds let you try AI logging from here.

export const PRO_PRICE = '₹30';
export const PRO_DAILY_AI = 30;

const tick = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
const spark =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5 13.6 8 18 9.5l-4.4 1.6L12 15.5l-1.6-4.4L6 9.5 10.4 8Z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7Z"/></svg>';

export const PRO_PERKS = ['Describe a meal in your own words', 'Snap a photo of your plate', 'Every item shown for you to edit before it is saved', `Up to ${PRO_DAILY_AI} AI logs a day`];

sheetView('pro', () => ({
  title: 'Cut to 90 Pro',
  sub: 'Log a meal in one sentence',
  body: `<div class="card prodemo" aria-hidden="true">
    <p class="proq">"2 rotis and a bowl of paneer curry"</p>
    <div class="prorow"><span><b>Chapati/roti × 2</b><small>72 g</small></span><span class="num">145 kcal</span></div>
    <div class="prorow"><span><b>Paneer curry</b><small>1 bowl, 202 g</small></span><span class="num">358 kcal</span></div>
    <div class="prosum"><span class="prospark">${spark}</span>Check it, then save<b class="num">503 kcal · 20 g protein</b></div>
  </div>
  <p class="note" style="margin:14px 2px 10px">Say what you ate the way you'd tell a friend, or snap your plate. Pro matches it to Indian foods and portions from the food database, for you to check.</p>
  <ul class="properks">${PRO_PERKS.map((p) => `<li>${tick}${p}</li>`).join('')}</ul>
  <div class="proprice"><b class="num">${PRO_PRICE}</b><small>a month</small></div>
  ${aiReady() ? `<button class="btn wide" data-act="protry">${spark}Try AI logging</button>` : '<button class="btn wide" disabled>Coming soon</button>'}
  <p class="note" style="text-align:center;margin-top:10px">Pro will be billed through Google Play, and you can cancel any time. Food search, meal plans, workouts, progress and the shopping list stay free.</p>`,
}));

export const openPro = () => {
  haptic('tap');
  openSheet('pro');
};

act({
  pro: () => openPro(),
  protry: () => openAi('describe', slotNow()),
});
