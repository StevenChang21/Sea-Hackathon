// Prototype: which of three side-by-side layouts reads best for a judge on #/model?
import React, {useEffect, useState} from 'react';
import {InfoTip, Plot} from './WeekChart';
import './judgeChartsPrototype.css';

const layouts = {A:'Agent columns', B:'Metric spotlight', C:'Scorecard'};
const agents = [['control','Control'], ['context','Our agent']];
const metrics = {
  inventory: {label:'Inventory', unit:'units', max:60, lines:[
    ['Sold','#30609b',d => d.sold], ['At close','#13715e',d => d.closing], ['Ordered','#a34c20',d => d.ordered]]},
  demand: {label:'Demand', unit:'units per day', max:60, lines:[
    ['Observed sales','#30609b',d => d.sold], ['Prior estimate','#7652a1',(_d,i,days) => days[i-1]?.closingEstimate ?? null]]},
  profit: {label:'Seller profit', unit:'RM', max:800, lines:[['Profit','#13715e',d => Number(d.profit)]]},
  cost: {label:'Stock decision cost', unit:'RM', max:800, lines:[['Cost','#a34c20',d => Number(d.cost)]]},
  repeats: {label:'Repeat questions', unit:'count', max:2, lines:[['Repeats','#7652a1',d => d.repeats]]},
  nfr: {label:'7-day non-fulfilment', unit:'%', max:10, lines:[['Rate','#30609b',d => d.nfr == null ? null : 100*d.nfr]]},
};
const currency = new Intl.NumberFormat('en-MY',{style:'currency',currency:'MYR'});
const date = day => Number(day.date.slice(-2)) + ' Dec';
function action(d) {
  if (d.answer !== null) return d.repeats ? 'Asked the seller again' : 'Asked the seller';
  if (d.candidate !== null && d.record) return 'Used the saved answer';
  return d.ordered ? 'Placed a restock' : 'Skipped the restock';
}
function ArmTitle({name,day}) {
  return <div className="proto-arm-title"><h2>{name}</h2>
    <InfoTip label={'About ' + name}>{name === 'Control' ? 'Uses the recent review history.' : 'Uses the same policy and can retrieve records from earlier reviews.'}</InfoTip>
    <p>{action(day)}</p></div>;
}
function Chart({metric,days,index,truth}) {
  const {label,unit,max,lines} = metrics[metric];
  const series = lines.map(([name,color,read]) => ({name,color,values:days.map(read)}));
  if (metric === 'demand' && truth) series.push({name:'Simulated demand',color:'#a34c20',values:truth,dashed:true});
  return <div className="proto-chart">
    <Plot label={label} unit={unit} series={series} index={index} count={days.length} ceiling={max}/>
    <div className="proto-dates"><span>{date(days[0])}</span><span>{date(days.at(-1))}</span></div>
  </div>;
}
function ArmResults({day}) {
  return <dl className="proto-results">{[['Seller profit',currency.format(day.profit)],['Stock decision cost',currency.format(day.cost)],
    ['Repeat questions',day.repeats + ' / ' + day.opportunities + ' reviews'],
    ['7-day non-fulfilment',day.nfr == null ? day.windowStatus : (day.nfr*100) + '% · ' + day.failed + '/' + day.orders]].map(([label,value]) =>
      <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}
function Columns({week,index,truth}) {
  return <div className="proto-columns">{agents.map(([arm,name]) => <section className={'proto-arm proto-'+arm} key={arm}>
    <ArmTitle name={name} day={week[arm][index]}/>
    <Chart metric="inventory" days={week[arm]} index={index}/>
    <Chart metric="demand" days={week[arm]} index={index} truth={truth}/>
    <h3>Performance</h3>
    <Chart metric="repeats" days={week[arm]} index={index}/>
    <Chart metric="profit" days={week[arm]} index={index}/>
    <Chart metric="cost" days={week[arm]} index={index}/>
    <Chart metric="nfr" days={week[arm]} index={index}/>
    <ArmResults day={week[arm][index]}/>
  </section>)}</div>;
}
function Spotlight({week,index,truth,metric,setMetric}) {
  return <div className="proto-spot"><label>Compare <select value={metric} onChange={e=>setMetric(e.target.value)}>
    {Object.entries(metrics).map(([key,m])=><option key={key} value={key}>{m.label}</option>)}</select></label>
    <div className="proto-columns">{agents.map(([arm,name]) => <section key={arm} className={'proto-arm proto-'+arm}>
      <ArmTitle name={name} day={week[arm][index]}/><Chart metric={metric} days={week[arm]} index={index} truth={truth}/>
      {metric === 'nfr' && <small>{week[arm][index].windowStatus}</small>}
    </section>)}</div></div>;
}
function Scoreboard({week,index,truth}) {
  const rows = [
    ['Observed sales','units',60,d=>d.sold],['Closing stock','units',60,d=>d.closing],
    ['Ordered','units',60,d=>d.ordered],['Prior demand estimate','units',60,(_d,days)=>days[index-1]?.closingEstimate],
    ...(truth ? [['Simulated demand','units',60,()=>truth[index]]] : []),
    ['Seller profit','RM',800,d=>Number(d.profit)],['Stock decision cost','RM',800,d=>Number(d.cost)],
    ['Repeat questions','',2,d=>d.repeats],['7-day non-fulfilment','%',10,d=>d.nfr == null ? null : d.nfr*100],
  ];
  return <section className="proto-board"><table><thead><tr><th>{date(week.control[index])}</th>{agents.map(([arm,name]) =>
    <th key={arm} scope="col">{name}<small>{action(week[arm][index])}</small></th>)}</tr></thead>
    <tbody>{rows.map(([label,unit,max,read])=><tr key={label}><th scope="row">{label}</th>{agents.map(([arm])=>{
      const value=read(week[arm][index],week[arm]);
      const text=value==null ? (label==='7-day non-fulfilment' ? 'Awaiting full window' : 'Unavailable') :
        unit==='RM' ? currency.format(value) : unit==='%' ? value+'%' : [value,unit].join(' ').trim();
      return <td key={arm}><b>{text}</b>{value!=null && <div className={'proto-track proto-'+arm}><i style={{width:(100*value/max)+'%'}}/></div>}</td>;
    })}</tr>)}</tbody></table></section>;
}
function activeLayout() {
  const key = new URLSearchParams(location.search).get('variant');
  return Object.hasOwn(layouts,key) ? key : 'A';
}
export default function JudgeChartsPrototype({week,index}) {
  const [layout,setLayout] = useState(activeLayout);
  const [reveal,setReveal] = useState(false);
  const [metric,setMetric] = useState('repeats');
  function cycle(step) {
    const keys = Object.keys(layouts);
    const key = keys[(keys.indexOf(layout)+step+keys.length)%keys.length];
    const url = new URL(location.href);
    url.searchParams.set('variant',key);
    history.replaceState(history.state,'',url);
    setLayout(key);
  }
  useEffect(()=>{
    function keydown(e) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.target.isContentEditable || e.target.closest('input,select,textarea')) return;
      if (e.key==='ArrowLeft' || e.key==='ArrowRight') {e.preventDefault(); cycle(e.key==='ArrowRight'?1:-1);}
    }
    window.addEventListener('keydown',keydown);
    return ()=>window.removeEventListener('keydown',keydown);
  },[layout]);
  const Screen = {A:Columns,B:Spotlight,C:Scoreboard}[layout];
  return <><div className="proto-toolbar"><b>Through {date(week.control[index])}</b>
    {(layout!=='B' || metric==='demand') && <><label><input type="checkbox" checked={reveal} onChange={e=>setReveal(e.target.checked)}/> Reveal simulated demand</label>
    <InfoTip label="Who can see simulated demand?">Judges can reveal buyer demand for completed days. Both agents estimate from eligible sales visible at the previous close.</InfoTip></>}</div>
    <Screen week={week} index={index} truth={reveal ? week.judgeDemand : null} metric={metric} setMetric={setMetric}/>
    <div className="proto-switch" role="group" aria-label="Prototype layouts">
      <button aria-label="Previous layout" onClick={()=>cycle(-1)}>←</button>
      <b>Prototype {layout} · {layouts[layout]}</b>
      <button aria-label="Next layout" onClick={()=>cycle(1)}>→</button>
    </div></>;
}
