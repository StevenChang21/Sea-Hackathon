import React, {useEffect, useRef, useState} from 'react';
import {sellers} from './sellers';
import {sellerLink} from './sellerNavigation';
import {makeWorld, policies, simulate} from './simulation';
import {modelUrl, remotePolicy} from './model';
import {CostChart, DemandChart} from './Charts';
import {ReplayOrderExport} from './OrderExport';
import './comparison.css';

const money = new Intl.NumberFormat('en-MY', {style:'currency', currency:'MYR'});
const dateFormat = new Intl.DateTimeFormat('en-GB', {day:'numeric', month:'short', timeZone:'UTC'});
const formatDate = date => dateFormat.format(new Date(date + 'T00:00:00Z'));
const chartEntries = [['baseline',{label:'Fixed reorder baseline'}], ['model',{label:'Agentic model'}]];

function PolicyPanel({name,day,seller,empty,target,model=false}) {
  return <section className="policy-panel"><h2>{name}</h2>
    {day ? <><div className="policy-cost"><small>Cumulative cost</small><strong>{money.format(day.cost)}</strong></div>
    <dl><div><dt>Stockout SKU-days</dt><dd>{day.downtime}</dd></div><div><dt>Units ordered</dt><dd>{day.ordered}</dd></div></dl>
    <DemandChart day={day} target={target}/>
    <div className="scroll"><table><caption>Decisions · {formatDate(day.date)}</caption><thead><tr><th>SKU</th><th>Sold</th><th>Proposed</th>{model && <th>After sizing</th>}<th>Ordered</th></tr></thead>
    <tbody>{day.rows.map((r,i)=><tr key={r.id}><th>{seller.items[i]}</th><td>{r.sold}</td><td>{r.proposed}</td>{model && <td>{r.requested}</td>}<td>{r.order}<small>{r.reason}</small></td></tr>)}</tbody></table></div>
    {model && <details className="decision-source"><summary>How to read this log</summary>
      <p>Proposed is the quantity returned by the decision service. After sizing applies the seller’s order multiplier. Ordered is what entered the delivery schedule after supplier and seller limits.</p>
      <a href="https://github.com/StevenChang21/Sea-Hackathon/blob/6a387e1/frontend/src/model.js#L15-L32">Model request and response</a>
      <a href="https://github.com/StevenChang21/Sea-Hackathon/blob/6a387e1/frontend/src/settings.js#L25-L34">Order guardrails</a>
    </details>}</> : <p>{empty}</p>}</section>;
}

function ComparisonReplay({baseline,modelDays,running,seller,seed,target}) {
  const count = modelDays === null ? baseline.length : modelDays.length;
  const last = count - 1;
  const [cursor,setCursor] = useState(modelDays === null ? last : 0);
  const [playing,setPlaying] = useState(running);
  const [stride,setStride] = useState(1);
  const [speed,setSpeed] = useState(1);
  const next = Math.min(cursor + stride,last);
  const waiting = running && cursor + stride > last;
  const atEnd = cursor >= last;
  const day = count > 0 ? baseline[cursor] : null;
  const increment = stride === 1 ? 'day' : 'week';

  useEffect(() => {
    if (!playing || waiting) return;
    if (atEnd) {setPlaying(false); return;}
    const timer = setTimeout(()=>setCursor(next),1000 / speed);
    return () => clearTimeout(timer);
  }, [playing,waiting,atEnd,next,speed]);

  function seek(index) {
    setPlaying(false);
    setCursor(index);
  }
  function togglePlayback() {
    if (!playing && cursor === last && !running) setCursor(0);
    setPlaying(value=>!value);
  }

  return <><section className="panel replay-panel" aria-labelledby="replay-title">
    <div className="replay-header"><h2 id="replay-title">Cumulative inventory cost</h2>
      {day && <div className="replay-date"><strong>{formatDate(day.date)}</strong><span>Day {cursor+1} of {baseline.length}</span></div>}</div>
    {day ? <><CostChart runs={{baseline,model:modelDays}} entries={modelDays===null?chartEntries.slice(0,1):chartEntries} selected={modelDays===null?'baseline':'model'} step={cursor} formatDate={formatDate}/>
      <div className="replay-track"><input type="range" aria-label="Replay day" aria-valuetext={'Day '+(cursor+1)+', '+formatDate(day.date)} min="1" max={count} value={cursor+1} disabled={count<2} onChange={e=>seek(Number(e.target.value)-1)}/>
      <div className="axis"><span>{formatDate(baseline[0].date)}</span><span>{formatDate(baseline[last].date)}</span></div></div>
      <div className="replay-controls"><div className="transport">
        <button type="button" aria-label={'Previous '+increment} onClick={()=>seek(Math.max(0,cursor-stride))} disabled={cursor===0}>Back</button>
        <button type="button" className="primary" onClick={togglePlayback} disabled={count<2 && !running}>{playing?'Pause':'Play replay'}</button>
        <button type="button" aria-label={'Next '+increment} onClick={()=>seek(next)} disabled={cursor>=last}>Next</button>
      </div><div className="replay-options"><label>Step<select aria-label="Replay step" value={stride} onChange={e=>setStride(Number(e.target.value))}><option value="1">Daily</option><option value="7">Weekly</option></select></label>
      <label>Speed<select aria-label="Playback speed" value={speed} onChange={e=>setSpeed(Number(e.target.value))}>{[0.5,1,2,4].map(rate=><option key={rate} value={rate}>{rate}×</option>)}</select></label></div></div>
    </> : <p>{running?'Waiting for the first model day.':'No completed model days to replay.'}</p>}
  </section><div className={modelDays===null ? "baseline-detail" : "policy-pair"}>
    <PolicyPanel name="Fixed reorder baseline" day={day} seller={seller} target={target} empty="Waiting for the first comparison day."/>
    {modelDays!==null && <PolicyPanel model name="Agentic model" day={modelDays?.[cursor]} seller={seller} target={target} empty="Waiting for the first completed model day."/>}
  </div>
    {count>0 && <ReplayOrderExport shop={sellers.indexOf(seller)} scenario={seller.fixture.id} seed={seed}
      runs={modelDays===null ? {baseline} : {baseline:baseline.slice(0,count),model:modelDays}}/>}
  </>;
}

export default function ModelRoom({settings,shop=settings.seller}) {
  const [seed,setSeed] = useState(1);
  const [config,setConfig] = useState(null), [configError,setConfigError] = useState('');
  const [baseline,setBaseline] = useState(null), [modelDays,setModelDays] = useState(null);
  const [runId,setRunId] = useState(0), [status,setStatus] = useState('Ready'), [error,setError] = useState('');
  const active = useRef(null);
  const seller = sellers[shop];
  const running = status==='Running';
  const showBaseline = modelDays===null || (!running && modelDays.length===0);

  useEffect(() => {
    const load = new AbortController();
    async function configure() {
      try {
        const response = await fetch('./model-config.json',{cache:'no-store',signal:load.signal});
        if (!response.ok) throw Error('Model configuration unavailable');
        const data = await response.json();
        setConfig({endpoint:modelUrl(data.decisionEndpoint,location.origin), app:modelUrl(data.modelAppUrl,location.origin)});
      } catch(e) {if (!load.signal.aborted) setConfigError(e.message);}
    }
    configure();
    return () => {load.abort(); active.current?.abort();};
  }, []);

  useEffect(() => {
    let current = true;
    setBaseline(null); setModelDays(null); setStatus('Ready'); setError('');
    simulate(seller.fixture,makeWorld(seller.fixture,seed),policies.fixed,undefined,settings)
      .then(days=>{if(current) setBaseline(days);})
      .catch(e=>{if(current) setError(e.message);});
    return () => {current=false;};
  }, [seller,seed,settings]);

  async function run() {
    if (!config?.endpoint || active.current) return;
    const control = new AbortController();
    active.current = control;
    setModelDays([]); setRunId(id=>id+1); setStatus('Running'); setError('');
    try {
      await simulate(seller.fixture,makeWorld(seller.fixture,seed),remotePolicy(config.endpoint,control.signal,settings),day=>{
        if (!control.signal.aborted) setModelDays(days=>[...days,day]);
      },settings);
      if (!control.signal.aborted) setStatus('Complete');
    } catch(e) {if(!control.signal.aborted) {setError(e.message);setStatus('Interrupted');}}
    finally {if(active.current===control) active.current=null;}
  }
  function stop() {
    active.current?.abort();
    active.current=null;
    setStatus('Stopped');
  }
  return <main className="compare"><div className="page-title"><div><h1>Model sandbox</h1><p>{seller.name} · {seller.place} · {seller.scenario}</p></div><a href={sellerLink('/model',shop)}>Recorded comparison</a></div>
    <section className="panel toolbar"><label>Seller<select aria-label="Seller" value={shop} disabled={running} onChange={e=>{location.hash=sellerLink('/model/sandbox',e.target.value);}}>{sellers.map((s,i)=><option key={s.name} value={i}>{s.name} · {s.category}</option>)}</select></label>
      <label>Replay seed<select value={seed} disabled={running} onChange={e=>setSeed(+e.target.value)}>{seller.fixture.seeds.map(n=><option key={n}>{n}</option>)}</select></label>
      <div className="control"><span role="status">{modelDays===null?'Baseline preview':status+' · '+modelDays.length+' of '+baseline.length+' days'}</span>
        {config?.endpoint && (running ? <button onClick={stop}>Stop run</button> : <button className="primary" disabled={!baseline} onClick={run}>{modelDays===null?'Run comparison':'New comparison'}</button>)}</div></section>
    {(error || configError) && <p role="alert">{error || configError}{modelDays?.length===0 && !running && ' Showing the baseline replay.'}</p>}
    {baseline && <ComparisonReplay key={shop+'-'+seed+'-'+runId+'-'+showBaseline} baseline={baseline} modelDays={showBaseline ? null : modelDays} running={running} seller={seller} seed={seed} target={settings.fillTarget}/>}
    {!config?.endpoint && <p className="policy-note">For a recorded decision with inventory, demand and supplier evidence, <a href={sellerLink('/evaluation/policy',shop)}>inspect the stock policy trace</a>.</p>}
    <p className="policy-note">Order sizing · {settings.level} · {settings.maxUnits} units per order · Paused listings {settings.holdPaused?'held':'eligible'} · <a href={sellerLink('/dashboard',shop)}>Edit settings</a></p>
    {config?.app && <p><a className="action" href={config.app} target="_blank" rel="noreferrer">Open model app</a></p>}
    <details><summary>{config?.endpoint ? 'Model connection' : 'Connect a model for side-by-side results'}</summary><p>Set <code>decisionEndpoint</code> in <code>frontend/public/model-config.json</code> to your decision API and publish the updated configuration. Each completed model day becomes available for replay.</p></details></main>;
}
