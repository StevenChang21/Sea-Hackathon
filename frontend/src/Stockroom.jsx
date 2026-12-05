import React, {useEffect, useState} from 'react';
import {sellers} from './sellers';
import {makeWorld, policies, simulate} from './simulation';
const cash = n => 'RM ' + Math.round(n).toLocaleString('en-MY');
const dateLabel = date => new Date(date + 'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
import {CostChart,DemandChart} from './Charts';
import {ReplayOrderExport} from './OrderExport';
import DemandStockChart from './DemandStockChart';
import QuickGuide from './QuickGuide';
const explanations = {
  jordan: 'At the start of each day, Jordan’s rule checks recent sales, upcoming campaigns and deliveries already on the way. Once it knows the delivery time and supplier cap, it asks for enough stock to cover the projected shortage.',
  fixed: 'Add remaining listing stock to units already on order. At 10 units or fewer, request 25. Above 10, order zero. For example, 4 remaining + 6 incoming triggers an order; 4 + 7 does not.',
  average: 'Average up to seven days of observed sales, including zero-sales days. Target enough units for the delivery lead time plus three days, then order the gap after counting remaining and incoming units.',
  smooth: 'Weight the latest observed sales at 30% and the previous estimate at 70%, starting at three units per day. Order enough to cover the lead time plus three days and a safety buffer, after counting remaining and incoming units.'
};
const policyEntries = Object.entries(policies);
const comparisonPolicies = {jordan:'fixed', fixed:'jordan'};

function TradingActivity({series,step,seller}) {
  const day=series[step];
  const products=day.rows.map((row,i)=>({...row,name:seller.items[i]})).sort((a,b)=>b.sold-a.sold);
  const highest=Math.max(1,products[0].sold);
  const events=[];
  for (let i=step; i>=0 && events.length<4; i--) {
    for (const [j,row] of series[i].rows.entries()) {
      for (const [type,units] of [['Restock ordered',row.order],['Delivery received',row.arrived]]) {
        if (units && events.length<4) events.push({type,units,sku:row.id,product:seller.items[j],date:series[i].date});
      }
    }
  }
  return <div className="activity-grid">
    <section className="panel"><div className="heading"><h2>Supplier activity</h2><small>Through {dateLabel(day.date)}</small></div>
      {events.length ? <ol className="supplier-events">{events.map(event=><li key={[event.date,event.sku,event.type].join('-')}>
        <div><strong>{event.product}</strong><small>{event.type} · {dateLabel(event.date)}</small></div><b>{event.units} units</b>
      </li>)}</ol> : <p className="no-events">No restocks or deliveries through {dateLabel(day.date)}.</p>}
    </section>
    <section className="panel"><div className="heading"><h2>Units sold by SKU</h2><small>{dateLabel(day.date)}</small></div>
      <ol className="product-bars">{products.map(product=><li key={product.id}><div><span>{product.name}</span><b>{product.sold} units</b></div>
        <div className="product-track" aria-hidden="true"><i style={{width:100*product.sold/highest+'%'}}/></div></li>)}</ol>
    </section></div>;
}

export default function Stockroom({settings}) {
  const [shop, setShop] = useState(settings.seller), [key,setKey] = useState('jordan');
  const [seed,setSeed] = useState(1), [step,setStep] = useState(0);
  const [runs,setRuns] = useState(null), [error,setError] = useState('');
  const [playing,setPlaying] = useState(false);
  const [speed,setSpeed] = useState(1);
  function seek(next) {
    setPlaying(false);
    setStep(next);
  }
  const seller = sellers[shop];
  const comparisonKey = comparisonPolicies[key];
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

  return <>
    <main><div className="page-title"><div><h1>Inventory simulator</h1><p>{seller.place} · {seller.category} · {seller.scenario}</p></div>
    <label>Seller<select value={shop} onChange={e=>setShop(+e.target.value)}>{sellers.map((s,i)=><option key={s.name} value={i}>{s.name}</option>)}</select></label></div>
    <QuickGuide/>
    {day && <dl className="kpi-strip">{[
      ['Cumulative cost',cash(day.cost),'Through '+dateLabel(day.date)],
      ['Units ordered',day.ordered,'All three SKUs'],
      ['Demand filled',day.demand?(100*day.sold/day.demand).toFixed(1)+'%':'No demand','Target ≥ '+settings.fillTarget+'%'],
      ['Stockout rate',(100*day.downtime/day.skuDays).toFixed(1)+'%',day.downtime+' SKU-days · target ≤ '+settings.stockoutTarget+'%']
    ].map(([label,value,note])=><div key={label}><dt>{label}</dt><dd>{value}</dd><small>{note}</small></div>)}</dl>}
    <section className="toolbar"><label>Decision policy<select value={key} onChange={e=>setKey(e.target.value)}>{policyEntries.map(([k,p])=><option value={k} key={k}>{p.label}</option>)}</select></label>
    <label>Replay seed<select value={seed} onChange={e=>setSeed(Number(e.target.value))}>{seller.fixture.seeds.map(n=><option key={n}>{n}</option>)}</select></label>
    <label>Replay speed<select value={speed} onChange={e=>setSpeed(Number(e.target.value))}>{[1,2,4].map(n=><option value={n} key={n}>{n}×</option>)}</select></label><div className="control"><button className="primary" disabled={!day} onClick={()=>{if(step===end)setStep(0);setPlaying(!playing);}}>{playing?"Pause replay":step===end?"Replay again":"Play live replay"}</button><button onClick={()=>seek(0)}>Reset</button><button disabled={!day || step===end} onClick={()=>seek(step+1)}>Next day</button><button disabled={!day || step===end} onClick={()=>seek(end)}>Finish run</button></div></section>
    <details className="policy-explanation"><summary>How {policies[key].label} decides</summary><p>{explanations[key]}</p></details>
    {error && <p role="alert">{error}</p>}{!day && !error && <p role="status">Preparing replay…</p>}
    {day && <>
    <DemandStockChart series={series} seller={seller} step={step} seek={seek} formatDate={dateLabel}
      policyLabel={policies[key].label} primaryIsFixed={key==='fixed'}
      comparison={comparisonKey && {label:policies[comparisonKey].label, series:runs[comparisonKey]}}/>
    <div className="analytics-grid"><section className="panel"><div className="heading"><div><h2>Cumulative inventory cost</h2></div><span>{dateLabel(day.date)} 2026</span></div>
    <CostChart runs={runs} entries={policyEntries} selected={key} step={step} formatDate={dateLabel}/>
    </section><section className="panel"><DemandChart day={day} target={settings.fillTarget}/></section></div>
    <TradingActivity series={series} step={step} seller={seller}/>
    <section className="panel"><div className="heading"><h2>Daily SKU decisions</h2><ReplayOrderExport scenario={seller.fixture.id} seed={seed} runs={{[key]:series}}/></div><div className="scroll"><table><thead><tr>{['Product','Available','Sold','Remaining','Arrived','Ordered'].map(v=><th key={v}>{v}</th>)}</tr></thead>
    <tbody>{day.rows.map((r,i)=><tr key={r.id}><th>{seller.items[i]} <small>{r.reason} · SKU {r.id}{r.paused?' · paused':''}</small></th>{[r.available,r.sold,r.remaining,r.arrived,r.order].map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div></section>
    <section className="panel"><h2>Scoreboard through {dateLabel(day.date)}</h2><div className="scroll"><table><thead><tr><th>Policy</th><th>Total cost</th><th>Stockout SKU-days</th><th>Units ordered</th></tr></thead><tbody>{policyEntries.map(([k,p])=><tr key={k}><th>{p.label}</th><td>{cash(runs[k][step].cost)}</td><td>{runs[k][step].downtime}</td><td>{runs[k][step].ordered}</td></tr>)}</tbody></table></div></section>
    <details><summary>Scenario assumptions and scoring</summary><p>Fictional sellers. The replay uses the repository’s {seller.fixture.id} fixture. SKU A, B and C deliveries take 5, 7 and 10 days respectively. Orders are subject to supplier caps. A stockout SKU-day means zero listing stock at day end or a forced closure. Total cost includes lost margin on unfilled simulated demand, RM0.05 per unit held overnight and RM20 per order. Policies see observed sales and inventory, while the evaluator scores hidden demand.</p></details></>}</main></>;
}
