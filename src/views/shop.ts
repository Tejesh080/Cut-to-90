import { S, act, forms, render, save, toast, view } from '../app';
import { currencySymbol, esc, fmt, money, nice, num, sum, tickSvg, today, uid } from '../util';
import { PPD, SHOP_TEMPLATE, TRIM, storesFor, weeklyCost, type ShopItem } from '../data/shop';
import { mergePlanItems, planShopItems } from '../data/groceries';
import { scaledPlanDay } from '../logic';
import { dietOf } from '../nutrients';
import { haptic } from '../native';
import { tw, twAttr } from '../motion';

let editing: string | null = null;
let adding = false;
let resetArm = false;

const aud = () => S.prefs.currency === 'AUD';
/** Weekly amounts in whole rupees (pro-rated costs would otherwise show paise); dollars keep cents. */
const wk = (n: number) => money(aud() ? n : Math.round(n));
const total = () => sum(S.shop.items, weeklyCost) - (aud() && S.shop.trim ? sum(TRIM, (t) => t[1]) : 0);

function editor(it: ShopItem | null) {
  const STORES = storesFor(S.prefs.currency);
  const v = it ?? { id: '', name: '', qty: '', store: STORES[0], product: '', pack: 0, use: 1 };
  const mixed = it != null && it.pack == null;
  const cs = currencySymbol();
  return `<form class="edit" data-form="shopitem" data-k="${esc(v.id)}">
  <label>Item<input name="name" required maxlength="60" value="${esc(v.name)}"></label>
  <label>Store<select name="store">${STORES.map((s) => `<option ${s === v.store ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
  <label>Product or pack<input name="product" maxlength="80" value="${esc(v.product)}"></label>
  <label>Weekly amount<input name="qty" maxlength="40" value="${esc(v.qty)}" placeholder="e.g. 500 g"></label>
  ${mixed ? `<label>Weekly cost (${cs})<input name="weekly" type="number" inputmode="decimal" step="any" min="0" value="${(v.weekly ?? 0).toFixed(2)}"></label>` : `<label>Pack price (${cs})<input name="pack" type="number" inputmode="decimal" step="any" min="0" value="${(v.pack ?? 0).toFixed(2)}" required></label>
  <label>Packs per week<input name="use" type="number" inputmode="decimal" step="any" min="0" value="${v.use}" required></label>`}
  <div class="row" style="align-self:end"><button class="btn blue">Save</button>${it ? `<button type="button" class="ghost danger" data-act="sdel" data-k="${esc(it.id)}">Delete</button>` : `<button type="button" class="ghost" data-act="sadd">Cancel</button>`}</div></form>`;
}

function row(it: ShopItem) {
  const h = !!S.shop.have[it.id];
  return `<div class="si ${h ? 'have' : ''}"><button class="chk" data-act="have" data-k="${esc(it.id)}" aria-pressed="${h}" aria-label="Got ${esc(it.name)}">${tickSvg}</button>
  <div class="st"><b>${esc(it.name)}</b><small>${esc(it.qty)}${it.product ? ' from ' + esc(it.product) : ''}${it.checked ? ` · priced ${nice(it.checked)}` : ''}</small></div>
  <button class="pr" data-act="sedit" data-k="${esc(it.id)}" ><span class="sr">Edit ${esc(it.name)}, </span><b>${wk(weeklyCost(it))}</b><small>${it.pack != null ? money(it.pack) + (it.unit || ' pack') : 'a week'}</small></button>
  ${editing === it.id ? editor(it) : ''}</div>`;
}

const DIET_WORD = { veg: 'veg', egg: 'veg and egg', nonveg: 'non-veg', jain: 'Jain' } as const;
function planCard() {
  if (aud() || !S.profile) return '';
  const has = S.shop.items.some((i) => i.id.startsWith('plan-'));
  if (has)
    return `<div class="row sb" style="margin-top:12px"><small>Plan items use typical November 2026 prices. Tap a price to set yours.</small><button class="ghost sm" data-act="splan">Update from plan</button></div>`;
  return `<div class="card" style="margin-top:12px"><h3>Build this week's list from your meal plan</h3>
  <p class="note">Works out what to buy for your ${DIET_WORD[dietOf(S.profile)]} plan at ${fmt(S.targets.kcal)} kcal a day: cooked dal back to dry dal, roti to atta, curries to paneer, vegetables and oil. Typical prices you can change.</p>
  <button class="btn" data-act="splan">Build my list</button></div>`;
}

export function vShop() {
  const items = S.shop.items,
    haveN = items.filter((i) => S.shop.have[i.id]).length;
  const STORES = storesFor(S.prefs.currency);
  const stores = [...STORES, ...new Set(items.map((i) => i.store).filter((s) => !STORES.includes(s)))];
  const groups = stores
    .map((s) => {
      const its = items.filter((i) => i.store === s);
      if (!its.length) return '';
      return `<div class="store"><h3>${esc(s)}<small>${its.length} item${its.length > 1 ? 's' : ''}, ${wk(sum(its, weeklyCost))} a week</small></h3>${its.map(row).join('')}</div>`;
    })
    .join('');
  // With nothing on the list yet, a ₹0 total says nothing: lead with the plan card instead.
  const summary =
    items.length || aud()
      ? `<div class="card row sb" style="align-items:flex-end">
  <div style="flex:1;min-width:0"><small>Weekly food cost</small><div class="money">${wk(total())}</div>
  ${items.length ? `<div class="prog" role="progressbar" aria-label="Items in the ${aud() ? 'trolley' : 'bag'}" aria-valuemin="0" aria-valuemax="${items.length}" aria-valuenow="${haveN}"><i ${twAttr('shopbag')} style="${tw('shopbag', 'width', ((haveN / items.length) * 100).toFixed(1) + '%', '0%')}"></i></div>` : ''}
  <small>${haveN === items.length && items.length ? `Everything's in the ${aud() ? 'trolley' : 'bag'}.` : `${haveN} of ${items.length} in the ${aud() ? 'trolley' : 'bag'}.`}${aud() ? ` Template prices checked ${nice(S.shop.checked, true)}.` : ''}</small></div>
  ${aud() ? `<button class="switch" data-act="trim" aria-pressed="${S.shop.trim}"><i></i><span><b>Hardcore trim</b><br><small>Save ${money(sum(TRIM, (t) => t[1]))} a week</small></span></button>` : ''}</div>`
      : '';
  return `<section class="wrap">${summary}
  ${aud() && S.shop.trim ? `<div class="card" style="margin-top:14px"><h3>Trim swaps</h3><ul class="list">${TRIM.map((t) => `<li><b>${t[0]}</b> (save ${money(t[1])})<br><small>${t[2]}</small></li>`).join('')}</ul></div>` : ''}
  ${planCard()}
  ${groups || `<div class="card" style="margin-top:14px"><h3>Your weekly groceries</h3><p class="note">Add what you buy each week with its price in ${aud() ? 'dollars' : 'rupees'}, and how many packs you use. The app adds up your weekly cost and lets you tick things off in the shop.</p></div>`}
  ${adding ? editor(null) : ''}
  <div class="row" style="margin-top:14px"><button class="btn blue" data-act="sadd">${adding ? 'Close' : 'Add item'}</button>${haveN ? '<button class="ghost" data-act="sclear">New week: clear ticks</button>' : ''}${aud() ? `<button class="ghost" data-act="sreset">${resetArm ? 'Tap again to reset' : 'Reset to starter list'}</button>` : ''}</div>
  <p class="note" style="margin-top:10px">Prices change weekly and by store. Tap any price to update it; the weekly total recalculates.${aud() ? ' The starter list is for Adelaide stores.' : ''}</p>
  ${aud() ? `<div class="card" style="margin-top:16px"><h3>Best protein per dollar</h3><div class="scroll"><table class="stack"><thead><tr><th>Protein source</th><th class="n">g per $1</th><th class="n">$ per 30 g</th><th class="n">% kcal protein</th><th>Why</th></tr></thead><tbody>
  ${PPD.map((r) => `<tr><td><b>${r[0]}</b></td><td class="n">${r[1]}</td><td class="n">${r[2]}</td><td class="n">${r[3]}</td><td>${r[4]}</td></tr>`).join('')}</tbody></table></div><p class="note">Based on the starter list prices in November 2026.</p></div>` : ''}</section>`;
}
view('shop', vShop, undefined, () => ({ sub: 'Weekly groceries', title: 'Shopping' }));

act({
  splan() {
    const had = S.shop.items.some((i) => i.id.startsWith('plan-'));
    // Typical prices, not checked by the user, so no date.
    const fresh = planShopItems([0, 1, 2, 3, 4, 5, 6].map((d) => scaledPlanDay(d)), '', dietOf(S.profile ?? {}));
    S.shop.items = mergePlanItems(S.shop.items, fresh);
    haptic('press');
    save();
    render(true);
    toast(had ? 'Updated from your meal plan' : `Added ${fresh.length} items from your meal plan`);
  },
  have(k) {
    if (S.shop.have[k]) delete S.shop.have[k];
    else S.shop.have[k] = 1;
    save();
    render(true);
  },
  sedit(k) {
    editing = editing === k ? null : k;
    adding = false;
    render(true);
  },
  sadd() {
    adding = !adding;
    editing = null;
    render(true);
  },
  sdel(k) {
    S.shop.items = S.shop.items.filter((i) => i.id !== k);
    delete S.shop.have[k];
    editing = null;
    save();
    render(true);
    toast('Item deleted');
  },
  trim() {
    S.shop.trim = !S.shop.trim;
    save();
    render(true);
  },
  sclear() {
    S.shop.have = {};
    save();
    render(true);
    toast('Ticks cleared for a new week');
  },
  sreset() {
    if (!resetArm) {
      resetArm = true;
      render(true);
      setTimeout(() => (resetArm = false), 4000);
      return;
    }
    resetArm = false;
    S.shop.items = SHOP_TEMPLATE.map((i) => ({ ...i }));
    S.shop.have = {};
    save();
    render(true);
    toast('Starter list restored');
  },
});

forms({
  shopitem(f) {
    const d = new FormData(f);
    const id = f.dataset.k || 'i-' + uid();
    const old = S.shop.items.find((i) => i.id === id);
    const name = String(d.get('name') || '').trim();
    if (!name) return toast('Name the item');
    const it: ShopItem = {
      id,
      name,
      store: String(d.get('store') || 'Other'),
      product: String(d.get('product') || '').trim(),
      qty: String(d.get('qty') || '').trim(),
      pack: old && old.pack == null ? null : num(d.get('pack')) ?? 0,
      use: old && old.pack == null ? 1 : num(d.get('use')) ?? 1,
      unit: old?.unit,
      checked: today(),
    };
    if (it.pack == null) it.weekly = num(d.get('weekly')) ?? 0;
    if (old) Object.assign(old, it);
    else S.shop.items.push(it);
    editing = null;
    adding = false;
    save();
    render(true);
    toast('Saved');
  },
});
