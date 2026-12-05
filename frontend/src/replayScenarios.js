import week from './supplierWeek.json';
import months from './supplierMonths.json';

export const replays = {
  week: {label:'Supplier cap · 7 days', title:'Supplier cap', data:week, stops:{2:'the first repeat question'}},
  cap: {label:'Supplier cap · 30 days', title:'Supplier cap', data:months.cap, stops:{2:'the first repeat question',6:'the sellout restock'}},
  ordinary: {label:'Ordinary demand · 30 days', title:'Ordinary demand', data:months.ordinary,
    stops:{3:'the first different restock',4:'the next delivery'}},
};

function ceiling(peak) {
  const step = 10 ** Math.floor(Math.log10(Math.max(1,peak)));
  return Math.max(step, Math.ceil(peak / step) * step);
}

export function chartScales(data) {
  const days = [...data.control,...data.context];
  return {
    inventory:ceiling(Math.max(data.safetyStock,...days.map(d=>Math.max(d.sold,d.closing,d.ordered)))),
    demand:ceiling(Math.max(...days.map(d=>Math.max(d.sold,d.closingEstimate ?? 0)),...data.judgeDemand)),
    money:ceiling(Math.max(...days.map(d=>Math.max(Number(d.profit),Number(d.cost))))),
  };
}

export function story(key,index) {
  const {data} = replays[key];
  const control = data.control[index], context = data.context[index];
  if (index === data.control.length-1) {
    const totals = rows => rows.reduce((sum,d)=>sum+d.sold,0);
    const title = key === 'week' ? 'The weekly result' : 'The monthly result';
    if (key === 'ordinary') return [title,`Control fulfilled ${totals(data.control)} orders and earned RM${control.profit}. Our agent fulfilled ${totals(data.context)} and earned RM${context.profit}.`];
    return [title,`Both agents fulfilled ${totals(data.control)} orders and earned RM${control.profit} each. Control repeated the supplier question ${control.repeats} times. Our agent repeated it ${context.repeats} times.`];
  }
  if (key !== 'ordinary') {
    if (index === 0) return ['The first supplier check',`Both agents forecast ${control.closingEstimate} units for tomorrow and aim to hold ${data.safetyStock} extra. They have ${control.closing} left, so they request a cap check on ${control.candidate} units. The seller allows ${control.ordered}.`];
    if (index === 1) return ['The delivery arrives',`The supplier delivers ${control.received} units. Only ${control.sold} sell. Both agents have enough stock for tomorrow and skip this order.`];
    if (index === 2) return ['The cap matters again',`After ${control.sold} sales, ${control.closing} units remain. Control asks the seller about the cap. Our agent recalls the answer from 1 Dec. Both order ${control.ordered}.`];
    if (index === 3) return ['A sellout hides demand',`The agents forecast ${data.control[index-1].closingEstimate}. Buyers wanted ${data.judgeDemand[index]} units, but only ${control.sold} were on the shelf. The agents see those sales and the empty shelf.`];
    if (control.fromSellout) return ['Restocking after a sellout',`All ${control.sold} units sell. Both forecast ${control.closingEstimate} for tomorrow and target ${data.safetyStock} extra units. The supplier accepts ${control.ordered}.`];
    return ['Replenishing the reserve',`Both agents sell ${control.sold} units and close with ${control.closing}. They order ${control.ordered} for the next morning.`];
  }
  if (index === 0) return ['An ordinary trading month','Both agents start with 17 units and face the same buyers. Each forecasts demand from its own sales evidence.'];
  if (index === 2) return ['Three days of sales',`The shop sold four, five and six units on successive days. Our agent saves a demand record. Both agents order ${control.ordered} units for tomorrow.`];
  if (index === 3) return ['The first different restock',`Both have ${control.closing} units left. Control orders ${control.ordered}. Our agent uses its saved sales record and orders ${context.ordered}.`];
  if (index === 4) return ['The next delivery',`Control receives ${control.received} units and our agent receives ${context.received}. Buyers want ${data.judgeDemand[index]}. Control sells ${control.sold} and our agent sells ${context.sold}. Both sell out and order ${control.ordered} and ${context.ordered} units respectively.`];
  return ['Closing stock review',`Control sold ${control.sold} units and ordered ${control.ordered}. Our agent sold ${context.sold} and ordered ${context.ordered} for the next delivery.`];
}
