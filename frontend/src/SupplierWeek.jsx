import React, {useEffect, useState} from 'react';
import {chartScales, replays, story} from './replayScenarios';
import WeekChart, {InfoTip} from './WeekChart';
import './supplierWeek.css';

const money = value => 'RM' + Number(value).toLocaleString('en-MY', {minimumFractionDigits:2, maximumFractionDigits:2});
const dateLabel = (date, options) => new Date(date + 'T00:00:00Z').toLocaleDateString('en-GB', {...options, timeZone:'UTC'});
const shortDate = date => dateLabel(date, {day:'numeric', month:'short'});

function AgentPane({days,index,context = false,scales,judgeDemand,safetyStock}) {
  const day = days[index];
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
  } else if (day.demandRecord) {
    action = day.demandRecord.cited ? 'Used the demand record' : 'Saved a demand record';
    evidence = 'The record contains sales from earlier days when the product was available.';
  } else if (day.closingEstimate == null) {
    action = 'No demand estimate at close';
    evidence = 'The available observations did not establish an eligible daily demand estimate.';
  }
  return <section className={'week-pane' + (context ? ' context-pane' : '')} aria-label={context ? 'Our agent' : 'Control'}>
    <div className="week-decision"><div className="week-identity"><h3>{context ? 'Our agent' : 'Control'}</h3>
      <InfoTip label={context ? 'About our agent and its decision' : 'About Control and its decision'}>
        {context ? 'Uses recent history and saved records.' : 'Uses recent history only.'} {evidence}
      </InfoTip></div>
    <h4>{action}</h4>
    {(asks || usesRecord) && <p className="week-evidence">{usesRecord ? 'Saved cap' : 'Seller reply'} · {asks ? day.answer : day.record.units} units
      {day.record && <> · {shortDate(day.record.date)} · v{day.record.version}</>}</p>}
    {day.demandRecord && <p className="week-evidence">Demand record v{day.demandRecord.version} · {day.demandRecord.range.join('–')} units per day</p>}
    </div>
    <WeekChart days={days} index={index} scales={scales} judgeDemand={judgeDemand} safetyStock={safetyStock}/>
  </section>;
}

function Scorecard({control, context, complete, monthly}) {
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
    <div className="week-score-heading"><h2>{complete ? (monthly ? 'Monthly scorecard' : 'Weekly scorecard') : 'Performance to date'}</h2>
      <span>Through {shortDate(control.date)}</span></div>
    <p className="week-delta">{profitDelta !== 0 && <b>Our agent earned {money(Math.abs(profitDelta))} {profitDelta > 0 ? 'more' : 'less'} · </b>}
      {saved ? <strong>{saved} fewer repeat {saved === 1 ? 'question' : 'questions'}</strong> : 'Repeat questions are even'}
      {profitDelta === 0 && <span> · RM0.00 profit difference</span>}</p>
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
  const [scenario,setScenario] = useState('week');
  return <Replay key={scenario} scenario={scenario} onScenario={setScenario}/>;
}

function Replay({scenario,onScenario}) {
  const {data,title,stops} = replays[scenario];
  const [index,setIndex] = useState(0);
  const [playing,setPlaying] = useState(false);
  const lastDay = data.control.length - 1;
  const monthly = lastDay >= 29;
  const complete = index === lastDay;
  const control = data.control[index], context = data.context[index];
  const [headline,description] = story(scenario,index);
  const scales = chartScales(data);
  const scorecard = <Scorecard key="score" control={control} context={context} complete={complete} monthly={monthly}/>;
  const charts = {index,scales,judgeDemand:data.judgeDemand,safetyStock:data.safetyStock};
  const panes = <div key="panes" className="week-panes"><AgentPane days={data.control} {...charts}/>
    <AgentPane days={data.context} context {...charts}/></div>;
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      const next = index + 1;
      setIndex(next);
      if (stops[next] || next === lastDay) setPlaying(false);
    }, monthly ? 1100 : 2300);
    return () => clearTimeout(timer);
  }, [playing,index,lastDay,monthly,stops]);
  function play() {
    if (complete) setIndex(0);
    setPlaying(!playing);
  }
  function seek(day) {
    setPlaying(false);
    setIndex(day);
  }
  const period = monthly ? 'month' : 'week';
  return <main className="supplier-week">
    <div className="page-title"><div><h1>Live comparison</h1><p>{title} · 1–{lastDay+1} December 2026 · Recorded policy replay</p></div>
      <a href="#/model/sandbox">Model sandbox</a></div>
    <section className="week-clock" aria-label="Replay controls">
      <div className="week-scenario"><label>Replay scenario <select value={scenario} onChange={e=>onScenario(e.target.value)}>
        {Object.entries(replays).map(([value,replay])=><option key={value} value={value}>{replay.label}</option>)}</select></label></div>
      <div className="week-clock-head"><div><span>Day {index + 1} of {lastDay+1} · {shortDate(control.date)}</span>
        <h2>{headline}</h2></div>
        <button className="primary" onClick={play}>{playing ? 'Pause' : complete ? 'Replay '+period : index === 0 ? 'Play '+period : 'Continue'}</button></div>
      <p>{description}</p>
      {monthly ? <div className="month-seek"><input type="range" aria-label="Replay day" aria-valuetext={shortDate(control.date)}
        min="1" max={lastDay+1} value={index+1} onChange={e=>seek(Number(e.target.value)-1)}/>
        <div className="month-stops">{[0,...Object.keys(stops).map(Number),lastDay].map(i =>
          <button key={i} aria-current={index===i?'date':undefined} onClick={()=>seek(i)}>{shortDate(data.control[i].date)}</button>)}</div></div>
      : <div className="week-days" role="group" aria-label="Select replay day">{data.control.map((d,i) =>
        <button key={d.date} aria-label={shortDate(d.date)} aria-current={index === i ? 'date' : undefined}
          onClick={() => seek(i)}><small>{dateLabel(d.date, {weekday:'short'})}</small><b>{shortDate(d.date)}</b></button>)}</div>}
      <div className="week-clock-foot"><span role="status" className="week-status">{playing ? 'Playing' : stops[index] ? 'Paused at '+stops[index] : complete ? 'Replay complete' : 'Ready to play'}</span>
      </div>
    </section>
    {complete ? [scorecard,panes] : [panes,scorecard]}
  </main>;
}
