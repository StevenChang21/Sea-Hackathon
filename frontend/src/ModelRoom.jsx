import React, {useState, useEffect, useRef} from 'react';
import {sellers} from './sellers';
import {makeWorld, policies, simulate} from './simulation';
import {modelUrl, remotePolicy} from './model';

const money = new Intl.NumberFormat('en-MY',{style:'currency',currency:'MYR'});
export default function ModelRoom() {
  const [config,setConfig] = useState(null), [shop,setShop] = useState(0), [seed,setSeed] = useState(1);
  const [progress,setProgress] = useState(null), [status,setStatus] = useState(''), [error,setError] = useState('');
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
    setProgress(null); setStatus(''); if(config) setError('');
  }
  async function run() {
    reset();
    const control = new AbortController();
    active.current = control;
    setStatus('Running');
    try {
      const world = makeWorld(seller.fixture,seed);
      const baseline = await simulate(seller.fixture,world,policies.fixed);
      await simulate(seller.fixture,world,remotePolicy(config.endpoint,control.signal),(day,index)=>{
        if (!control.signal.aborted) setProgress({day,baseline:baseline[index],index,total:world.length});
      });
      if (!control.signal.aborted) setStatus('Complete');
    } catch(e) {if(!control.signal.aborted) {setError(e.message);setStatus('Interrupted');}}
    finally {if(active.current===control) active.current=null;}
  }
  const running = status==='Running';
  return <main><div className="intro"><p className="eyebrow">MODEL SIMULATOR</p><h1>Model workspace</h1>
    <p>Run your learning model against the same seller history and scoring rules as the fixed reorder policy.</p></div>
    <section className="connection"><div><p className="eyebrow">MODEL CONNECTION</p><h2>{config?.endpoint?'Decision API configured':config?.app?'Model app configured':config?'Awaiting model connection':error?'Configuration unavailable':'Loading configuration…'}</h2>
    <p>{config?.endpoint?'Start a run to request decisions from your model.':config?.app?'Open the connected model application to run a simulation.':'The team can connect a decision API or a hosted model app when it is ready.'}</p></div>
    {config?.app && <a className="action" href={config.app} target="_blank" rel="noreferrer">Open model app</a>}</section>
    <section className="panel"><h2>Simulation setup</h2><div className="toolbar">
      <label>Seller<select value={shop} disabled={running} onChange={e=>{reset();setShop(+e.target.value);}}>{sellers.map((s,i)=><option key={s.name} value={i}>{s.name} · {s.category}</option>)}</select></label>
      <label>Replay seed<select value={seed} disabled={running} onChange={e=>{reset();setSeed(+e.target.value);}}>{seller.fixture.seeds.map(n=><option key={n}>{n}</option>)}</select></label>
      <div className="control">{running && <button onClick={()=>{active.current?.abort();setStatus('Stopped');}}>Stop</button>}
      <button className="primary" disabled={!config?.endpoint || running} onClick={run}>Run model</button></div></div>
      <p>{seller.scenario} · {seller.items.join(' / ')}</p></section>
    {error && <p role="alert">{error}</p>}
    <section className="panel"><div className="heading"><h2>Model results</h2><span role="status">{status}</span></div>
    {progress ? <><p>Day {progress.index+1} of {progress.total} · {progress.day.date}</p><progress value={progress.index+1} max={progress.total}/><div className="scroll"><table><thead><tr><th>Policy</th><th>Cost</th><th>Stockout SKU-days</th><th>Ordered units</th></tr></thead><tbody>
    {[['Learning model',progress.day],['Fixed reorder point',progress.baseline]].map(([name,d])=><tr key={name}><th>{name}</th><td>{money.format(d.cost)}</td><td>{d.downtime}</td><td>{d.ordered}</td></tr>)}</tbody></table></div>
    <p>Orders on {progress.day.date}</p><ul>{progress.day.rows.map((r,i)=><li key={r.id}>{seller.items[i]} · {r.order} units</li>)}</ul></>:
    <p>Completed trading days will appear here as the model runs.</p>}</section>
    <details><summary>Connect the model</summary><p>Set <code>decisionEndpoint</code> in <code>frontend/public/model-config.json</code> to your decision API, or set <code>modelAppUrl</code> to your hosted interface. Publish the updated configuration. The model page link stays the same.</p></details>
  </main>;
}
