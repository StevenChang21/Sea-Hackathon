import React, {useState, useEffect, useRef} from 'react';
import {sellers} from './sellers';
import {makeWorld, policies, simulate} from './simulation';
import {modelUrl, remotePolicy} from './model';

import {DemandChart} from './Charts';

const money = new Intl.NumberFormat('en-MY',{style:'currency',currency:'MYR'});
function PolicyPanel({name,day,seller,empty,target}) {
  return <section className="policy-panel"><h2>{name}</h2><div className="policy-cost"><small>Cumulative cost</small><strong>{day?money.format(day.cost):'—'}</strong></div>
    <dl><div><dt>Stockout SKU-days</dt><dd>{day?.downtime??'—'}</dd></div><div><dt>Units ordered</dt><dd>{day?.ordered??'—'}</dd></div></dl>
    {day && <DemandChart day={day} target={target}/>}
    {day ? <table><caption>Decisions · {day.date}</caption><thead><tr><th>SKU</th><th>Sold</th><th>Proposed</th><th>Ordered</th></tr></thead>
      <tbody>{day.rows.map((r,i)=><tr key={r.id}><th>{seller.items[i]}</th><td>{r.sold}</td><td>{r.proposed}</td><td>{r.order}<small>{r.reason}</small></td></tr>)}</tbody></table> : <p>{empty}</p>}</section>;
}
export default function ModelRoom({settings}) {
  const [config,setConfig] = useState(null), [shop,setShop] = useState(settings.seller), [seed,setSeed] = useState(1);
  const [progress,setProgress] = useState(null), [status,setStatus] = useState('Ready'), [error,setError] = useState('');
  const active = useRef(null);
  const seller = sellers[shop];
  useEffect(() => {
    const load = new AbortController();
    async function configure() {
      try {
        const response = await fetch('./model-config.json',{cache:'no-store',signal:load.signal});
        if (!response.ok) throw Error('Model configuration unavailable');
        const data = await response.json();
        setConfig({endpoint:modelUrl(data.decisionEndpoint,location.origin), app:modelUrl(data.modelAppUrl,location.origin)});
      } catch(e) {if (!load.signal.aborted) setError(e.message);}
    }
    configure();
    return () => {load.abort(); active.current?.abort();};
  }, []);
  function reset() {
    active.current?.abort(); active.current=null;
    setProgress(null); setStatus('Ready'); if(config) setError('');
  }
  async function run() {
    reset();
    const control = new AbortController();
    active.current = control;
    setStatus('Running');
    try {
      const world = makeWorld(seller.fixture,seed);
      const baseline = await simulate(seller.fixture,world,policies.fixed,undefined,settings);
      if(config.endpoint) {
        await simulate(seller.fixture,world,remotePolicy(config.endpoint,control.signal,settings),(day,index)=>{
          if (!control.signal.aborted) setProgress({day,baseline:baseline[index],index,total:world.length});
        },settings);
      } else {
        for (const [index,day] of baseline.entries()) {
          if(control.signal.aborted) return;
          setProgress({day:null,baseline:day,index,total:world.length});
          if(index<baseline.length-1) await new Promise(resolve=>setTimeout(resolve,850));
        }
      }
      if (!control.signal.aborted) setStatus('Complete');
    } catch(e) {if(!control.signal.aborted) {setError(e.message);setStatus('Interrupted');}}
    finally {if(active.current===control) active.current=null;}
  }
  const running = status==='Running';
  return <main className="compare"><div className="intro"><p className="eyebrow">MODEL SIMULATOR</p><h1>Live comparison</h1><p>Follow each policy’s orders and stockouts on the same trading day.</p></div>
    <section className="panel toolbar"><label>Seller<select value={shop} disabled={running} onChange={e=>{reset();setShop(+e.target.value);}}>{sellers.map((s,i)=><option key={s.name} value={i}>{s.name} · {s.category}</option>)}</select></label>
      <label>Replay seed<select value={seed} disabled={running} onChange={e=>{reset();setSeed(+e.target.value);}}>{seller.fixture.seeds.map(n=><option key={n}>{n}</option>)}</select></label>
      <div className="control">{running ? <button onClick={()=>{active.current?.abort();setStatus('Stopped');}}>Stop run</button> : <button className="primary" disabled={!config} onClick={run}>{config?.endpoint?'Run comparison':'Play baseline preview'}</button>}</div></section>
    {error && <p role="alert">{error}</p>}
    <p className="policy-note">Model settings · {settings.level} · {settings.maxUnits} units per order · Paused listings {settings.holdPaused?"held":"eligible"} · <a href="#/dashboard">Edit settings</a></p><div className="comparison-clock"><strong>{seller.scenario}</strong><span role="status">{status} · {progress?'Day '+(progress.index+1)+' / '+progress.total+' · '+progress.baseline.date:'Day 0'}</span></div>
    <div className="policy-pair"><PolicyPanel target={settings.fillTarget} name="Fixed reorder baseline" day={progress?.baseline} seller={seller} empty="Start a run to see the baseline decisions."/>
      <PolicyPanel target={settings.fillTarget} name="Agentic model" day={progress?.day} seller={seller} empty={config?.endpoint?'Waiting for the first completed model day.':'Awaiting model connection. The baseline can be previewed independently.'}/></div>
    {config?.app && <p><a className="action" href={config.app} target="_blank" rel="noreferrer">Open model app</a></p>}
    <details><summary>Connect the model</summary><p>Set <code>decisionEndpoint</code> in <code>frontend/public/model-config.json</code> to your decision API and publish the updated configuration. Each completed model day updates both panels together.</p></details></main>;
}
