import React, {useEffect, useState} from 'react';
import {sellers} from './sellers';
import {makeWorld, policies, simulate} from './simulation';
const cash = n => 'RM ' + Math.round(n).toLocaleString('en-MY');
const dateLabel = date => new Date(date + 'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
const colors = ['#cc471e','#356ab4','#346957','#913b69'];
const explanations = {
  fixed: 'Add remaining listing stock to units already on order. At 10 units or fewer, request 25. Above 10, order zero. For example, 4 remaining + 6 incoming triggers an order; 4 + 7 does not.',
  average: 'Average up to seven days of observed sales, including zero-sales days. Target enough units for the delivery lead time plus three days, then order the gap after counting remaining and incoming units.',
  smooth: 'Weight the latest observed sales at 30% and the previous estimate at 70%, starting at three units per day. Order enough to cover the lead time plus three days and a safety buffer, after counting remaining and incoming units.'
};
const policyEntries = Object.entries(policies);

export default function Stockroom({settings}) {
  const [shop, setShop] = useState(settings.seller), [key,setKey] = useState('fixed');
  const [seed,setSeed] = useState(1), [step,setStep] = useState(0);
  const [runs,setRuns] = useState(null), [error,setError] = useState('');
  const [playing,setPlaying] = useState(false);
  const [speed,setSpeed] = useState(1);
  function seek(next) {
    setPlaying(false);
    setStep(next);
  }
  const seller = sellers[shop];
  useEffect(() => {
    let current = true;
    setPlaying(false); setRuns(null); setError(''); setStep(0);
    const world = makeWorld(seller.fixture,seed);
    Promise.all(policyEntries.map(async ([id,policy]) => [id, await simulate(seller.fixture,world,policy,undefined,settings)]))
      .then(pairs => { if(current) setRuns(Object.fromEntries(pairs)); })
      .catch(e => {if(current) setError(e.message);});
    return () => {current=false;};
  },[seller,seed,settings]);
  const series = runs?.[key], day = series?.[step], end = series ? series.length-1 : 0;
  useEffect(() => {
    if (!playing || !day) return;
    if (step >= end) {setPlaying(false); return;}
    const timer = setTimeout(() => setStep(step + 1), 3000 / speed);
    return () => clearTimeout(timer);
  }, [playing, day, step, end, speed]);
  const max = runs ? Math.max(1,...Object.values(runs).map(s => s[end].cost)) : 1;
  return <>
    <main><div className="intro"><p className="eyebrow">BASELINE SIMULATOR</p><h1>Inventory simulator</h1>
    <p>Replay a seller’s trading day and compare replenishment decisions on identical demand.</p></div>
    <div className="shops">{sellers.map((s,i)=><button className={i===shop?'shop active':'shop'} aria-pressed={i===shop} onClick={()=>setShop(i)} key={s.name}>
      <small>{s.category}</small><strong>{s.name}</strong><span>{s.place} · {s.scenario}</span></button>)}</div>
    <section className="toolbar"><label>Decision policy<select value={key} onChange={e=>setKey(e.target.value)}>{policyEntries.map(([k,p])=><option value={k} key={k}>{p.label}</option>)}</select></label>
    <label>Replay seed<select value={seed} onChange={e=>setSeed(Number(e.target.value))}>{seller.fixture.seeds.map(n=><option key={n}>{n}</option>)}</select></label>
    <label>Replay speed<select value={speed} onChange={e=>setSpeed(Number(e.target.value))}>{[1,2,4].map(n=><option value={n} key={n}>{n}×</option>)}</select></label><div className="control"><button className="primary" disabled={!day} onClick={()=>{if(step===end)setStep(0);setPlaying(!playing);}}>{playing?"Pause replay":step===end?"Replay again":"Play live replay"}</button><button onClick={()=>seek(0)}>Reset</button><button disabled={!day || step===end} onClick={()=>seek(step+1)}>Next day</button><button disabled={!day || step===end} onClick={()=>seek(end)}>Finish run</button></div></section>
    {day && <section className="trading"><div className="heading"><div><p className="eyebrow">SHOP ACTIVITY</p><h2>{seller.name} · {dateLabel(day.date)}</h2></div><span className={playing?"onair running":"onair"}>{playing?"Replay running":step===end?"Replay complete":"Replay paused"} · Day {step+1}</span></div><div className="tradegrid" key={day.date}>{day.rows.map((r,i)=><article key={r.id}><small>SKU {r.id}</small><h3>{seller.items[i]}</h3><strong>{r.sold} <small>units sold</small></strong><p>{r.paused?"Listing paused":r.remaining===0?"Sold out at day end":r.remaining+" units left"}</p>{r.arrived>0 && <p className="event">Delivery received · {r.arrived} units</p>}{r.order>0 && <p className="event">Restock ordered · {r.order} units</p>}</article>)}</div></section>}
    <aside className="rule"><strong>{policies[key].label}</strong><p>{explanations[key]}</p></aside>
    {error && <p role="alert">{error}</p>}{!day && !error && <p role="status">Preparing replay…</p>}
    {day && <><div className="metrics">{[['Cumulative cost',cash(day.cost)],['Stockout SKU-days',day.downtime],['Units ordered',day.ordered],['Demand filled · target ≥ '+settings.fillTarget+'%',day.demand?(100*day.sold/day.demand).toFixed(1)+'%':'—'],['Stockout rate · target ≤ '+settings.stockoutTarget+'%',(100*day.downtime/day.skuDays).toFixed(1)+'%']].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
    <section className="panel"><div className="heading"><div><p className="eyebrow">POLICY COMPARISON</p><h2>Cumulative inventory cost</h2></div><span>{dateLabel(day.date)} 2026</span></div>
    <div className="legend">{policyEntries.map(([k,p],i)=><span key={k}><i style={{background:colors[i%4]}}/>{p.label}</span>)}</div>
    <svg viewBox="0 0 900 150" role="img" aria-label="Cumulative cost curves up to the selected day"><title>Policy cost in RM</title>{[15,70,130].map(y=><line key={y} x1="0" x2="900" y1={y} y2={y} stroke="#d8e4da"/>)}
    {policyEntries.map(([k],i)=><polyline key={k} fill="none" strokeWidth={k===key?4:2} stroke={colors[i%4]} points={runs[k].slice(0,step+1).map((d,j)=>[(j/end)*888+4,130-d.cost/max*117].join(',')).join(' ')}/>)}<circle cx={step/end*888+4} cy={130-day.cost/max*117} r="4" fill="#182e24"/></svg>
    <label className="timeline">Replay day {step+1} of {end+1}<input aria-label="Replay day" type="range" min="0" max={end} value={step} onChange={e=>seek(Number(e.target.value))}/></label>
    <div className="axis"><span>{dateLabel(series[0].date)}</span><span>{dateLabel(series[end].date)}</span></div></section>
    <section className="panel"><h2>Daily SKU decisions</h2><div className="scroll"><table><thead><tr>{['Product','Available','Sold','Remaining','Arrived','Ordered'].map(v=><th key={v}>{v}</th>)}</tr></thead>
    <tbody>{day.rows.map((r,i)=><tr key={r.id}><th>{seller.items[i]} <small>{r.reason} · SKU {r.id}{r.paused?' · paused':''}</small></th>{[r.available,r.sold,r.remaining,r.arrived,r.order].map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div></section>
    <section className="panel"><h2>Scoreboard through {dateLabel(day.date)}</h2><div className="scroll"><table><thead><tr><th>Policy</th><th>Total cost</th><th>Stockout SKU-days</th><th>Units ordered</th></tr></thead><tbody>{policyEntries.map(([k,p])=><tr key={k}><th>{p.label}</th><td>{cash(runs[k][step].cost)}</td><td>{runs[k][step].downtime}</td><td>{runs[k][step].ordered}</td></tr>)}</tbody></table></div></section>
    <details><summary>Scenario assumptions and scoring</summary><p>Fictional sellers. The replay uses the repository’s {seller.fixture.id} fixture. SKU A, B and C deliveries take 5, 7 and 10 days respectively. Orders are subject to supplier caps. A stockout SKU-day means zero listing stock at day end or a forced closure. Total cost includes lost margin on unfilled simulated demand, RM0.05 per unit held overnight and RM20 per order. Policies see observed sales and inventory, while the evaluator scores hidden demand.</p></details></>}</main></>;
}
