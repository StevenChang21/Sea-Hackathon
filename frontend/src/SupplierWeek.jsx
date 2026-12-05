import React, {useEffect, useState} from 'react';
import week from './supplierWeek.json';
import WeekChart, {InfoTip} from './WeekChart';
import JudgeChartsPrototype from './JudgeChartsPrototype';
import './supplierWeek.css';

const scenes = [
  ['The first supplier check', 'Both agents need 18 units. The seller tells them the supplier accepts up to 15 per order.'],
  ['The delivery arrives', 'Eight units sell today. Both agents have enough on the shelf to skip a restock.'],
  ['The cap matters again', 'After 42 sales, seven units remain. Watch how each agent checks the same 18-unit proposal.'],
  ['Demand exceeds the delivery', 'All 22 available units sell. Both agents place another 15-unit restock.'],
  ['A smaller restock', 'Both agents order just one unit. Control asks about the cap again.'],
  ['The shelf sells out', 'Eight units sell. Both agents submit the same restock for tomorrow.'],
  ['The weekly result', 'Both agents placed the same restocks. The difference is how often the seller had to repeat an answer.'],
];
const money = value => 'RM' + Number(value).toLocaleString('en-MY', {minimumFractionDigits:2, maximumFractionDigits:2});
const dateLabel = (date, options) => new Date(date + 'T00:00:00Z').toLocaleDateString('en-GB', {...options, timeZone:'UTC'});
const shortDate = date => dateLabel(date, {day:'numeric', month:'short'});
const turningPoint = week.control.findIndex((day, i) => day.repeats > week.context[i].repeats);
const lastDay = week.control.length - 1;

function AgentPane({day, context = false}) {
  const asks = day.answer !== null;
  const usesRecord = !asks && day.candidate !== null && day.record;
  let action = day.ordered ? 'Submitted a restock' : 'Skipped the restock';
  let evidence = day.ordered ? 'The stock review produced an accepted supplier order.' : 'No units were ordered at this review.';
  if (asks) {
    action = day.repeats ? 'Asked the seller again' : 'Asked the seller';
    evidence = `Seller confirmed a maximum of ${day.answer} units per order.`;
    if (day.record) evidence += ` Saved as supplier cap v${day.record.version}.`;
  } else if (usesRecord) {
    action = 'Used the saved answer';
    evidence = `Supplier cap v${day.record.version} · ${shortDate(day.record.date)}. The seller confirmed a maximum of ${day.record.units} units per order.`;
  } else if (day.candidate !== null) {
    evidence = 'The cap was available in the recent review history.';
  }
  return <section className={'week-pane' + (context ? ' context-pane' : '')} aria-label={context ? 'Our agent' : 'Control'}>
    <div className="week-identity"><h3>{context ? 'Our agent' : 'Control'}</h3>
      <InfoTip label={context ? 'About our agent and its decision' : 'About Control and its decision'}>
        {context ? 'Uses recent history and saved records.' : 'Uses recent history only.'} {evidence}
      </InfoTip></div>
    <h4>{action}</h4>
    {(asks || usesRecord) && <p className="week-evidence">{usesRecord ? 'Saved cap' : 'Seller reply'} · {asks ? day.answer : day.record.units} units
      {day.record && <> · {shortDate(day.record.date)} · v{day.record.version}</>}</p>}
    <dl className="week-stock">
      {[['Units sold',day.sold],['At close',day.closing],['Ordered',day.ordered]].map(([label,value]) =>
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  </section>;
}

function Scorecard({control, context, complete, index}) {
  const saved = control.repeats - context.repeats;
  const profitDelta = Number(context.profit) - Number(control.profit);
  const rate = d => d.nfr == null ? d.windowStatus : `${(100 * d.nfr).toFixed(0)}% · ${d.failed} of ${d.orders} orders · ${d.windowStatus}`;
  const repeats = d => d.opportunities ? `${d.repeats} in ${d.opportunities} ${d.opportunities === 1 ? 'review' : 'reviews'}` : '0 · No later reviews';
  const measures = [
    ['Simulated seller profit',d => money(d.profit)],
    ['Stock decision cost',d => money(d.cost)],
    ['7-day non-fulfilment · target <10%',rate],
    ['Repeated seller questions',repeats],
  ];
  return <section className="week-score" aria-label="Performance scorecard">
    <div className="week-score-heading"><h2>{complete ? 'Weekly scorecard' : 'Performance to date'}</h2>
      <span>Through {shortDate(control.date)}</span></div>
    <p className="week-delta">{saved ? <strong>{saved} fewer repeat {saved === 1 ? 'question' : 'questions'}</strong> : 'Repeat questions are even'}
      <span> · {money(Math.abs(profitDelta))} {profitDelta === 0 ? 'profit difference' : profitDelta > 0 ? 'more profit' : 'less profit'}</span></p>
    <WeekChart week={week} index={index}/>
    <table><thead><tr><th scope="col">KPI</th><th scope="col">Control</th><th scope="col">Our agent</th></tr></thead>
      <tbody>{measures.map(([label,format]) => <tr key={label}><th scope="row">{label}</th><td>{format(control)}</td><td>{format(context)}</td></tr>)}</tbody></table>
    <details><summary>Stock decision cost breakdown</summary>
      <table><thead><tr><th scope="col">Cost</th><th scope="col">Control</th><th scope="col">Our agent</th></tr></thead>
        <tbody>{[['Lost margin','lost'],['Holding cost','holding'],['Restock fees','fees']].map(([label,key]) =>
          <tr key={key}><th scope="row">{label}</th><td>{money(control[key])}</td><td>{money(context[key])}</td></tr>)}</tbody></table>
      <InfoTip label="How lost margin and non-fulfilment are counted">Unplaced demand after a sellout contributes to lost margin. Non-fulfilment counts only orders buyers placed.</InfoTip>
    </details>
  </section>;
}

export default function SupplierWeek() {
  const preview = import.meta.env.DEV && new URLSearchParams(location.search).has('variant');
  const [index,setIndex] = useState(preview ? turningPoint : 0);
  const [playing,setPlaying] = useState(false);
  const control = week.control[index], context = week.context[index];
  const complete = index === lastDay;
  const scorecard = <Scorecard key="score" control={control} context={context} complete={complete} index={index}/>;
  const panes = <div key="panes" className="week-panes"><AgentPane day={control}/><AgentPane day={context} context/></div>;
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      const next = index + 1;
      setIndex(next);
      if (next === turningPoint || next === lastDay) setPlaying(false);
    }, 2300);
    return () => clearTimeout(timer);
  }, [playing,index]);
  function play() {
    if (complete) setIndex(0);
    setPlaying(!playing);
  }
  return <main className={'supplier-week' + (preview ? ' judge-preview' : '')}>
    <div className="page-title"><div><h1>Live comparison</h1><p>Recorded supplier-cap replay · 1–7 December 2026 · Offline simulation</p></div>
      <a href="#/model/sandbox">Model sandbox</a></div>
    <section className="week-clock" aria-label="Replay controls">
      <div className="week-clock-head"><div><span>Day {index + 1} of {week.control.length} · {shortDate(control.date)}</span>
        <h2>{scenes[index][0]}</h2></div>
        <button className="primary" onClick={play}>{playing ? 'Pause' : complete ? 'Replay week' : index === 0 ? 'Play week' : 'Continue'}</button></div>
      <p>{scenes[index][1]}</p>
      <div className="week-days" role="group" aria-label="Select replay day">{week.control.map((d,i) =>
        <button key={d.date} aria-label={shortDate(d.date)} aria-current={index === i ? 'date' : undefined}
          onClick={() => {setPlaying(false); setIndex(i);}}><small>{dateLabel(d.date, {weekday:'short'})}</small><b>{shortDate(d.date)}</b></button>)}</div>
      <p role="status" className="week-status">{playing ? 'Playing' : index === turningPoint ? 'Paused at the first repeat question' : complete ? 'Replay complete' : 'Ready to play'}</p>
    </section>
    {preview ? <JudgeChartsPrototype week={week} index={index}/> : complete ? [scorecard, panes] : [panes, scorecard]}
  </main>;
}
