// Throwaway study on #/model?variant=A|B|C: which view helps a seller explain a closing stock decision?
import React from 'react';
import week from './supplierWeek.json';
import PrototypeSwitcher from './PrototypeSwitcher';
import './agentActivityPrototype.css';

const days = week.context;
const dateLabel = (day, options = {day:'numeric', month:'short'}) =>
  new Date(day.date + 'T00:00:00Z').toLocaleDateString('en-GB', {...options, timeZone:'UTC'});
const units = n => n + (n === 1 ? ' unit' : ' units');
const orderTitle = day => day.ordered ? 'Ordered ' + units(day.ordered) : 'No restock placed';

function decision(day) {
  if (day.closingEstimate === null) return 'No demand estimate';
  if (day.candidate === null) return 'Enough stock on hand';
  if (day.answer !== null) return 'Asked for the supplier cap';
  return day.candidate > day.ordered ? 'Applied your supplier cap' : 'Within your supplier cap';
}

function reviewFacts(day) {
  const next = days[days.indexOf(day) + 1];
  const estimate = day.closingEstimate === null ? 'The recent sellouts left no exact sales to estimate daily demand.'
    : 'Estimated demand was ' + units(day.closingEstimate) + ' per day.';
  let rationale = 'Closing stock covered the demand estimate. The agent skipped the restock.';
  if (day.closingEstimate === null) rationale = 'The agent skipped the restock because it had no demand estimate to size an order.';
  if (day.candidate !== null) {
    const cap = units(day.record.units) + ' per order';
    const evidence = day.answer !== null ? 'You confirmed a maximum of ' + cap + '.'
      : 'The agent used the cap you confirmed on ' + dateLabel(day.record) + ' (' + cap + ').';
    rationale = 'The stock gap was ' + units(day.candidate) + '. ' + evidence;
  }
  return [
    {label:'Stock at close', value:units(day.closing), detail:units(day.received) + ' arrived and ' + units(day.sold) + ' sold. ' + estimate},
    {label:'Agent decision', value:decision(day), detail:rationale},
    {label:'Supplier outcome', value:day.ordered ? units(day.ordered) + ' accepted' : 'No order submitted',
      detail:day.ordered ? units(next.received) + ' arrived on ' + dateLabel(next) + '.' : 'The review ended without a supplier order.'}
  ];
}

function WeeklyActivity({day, select}) {
  const orders = days.filter(d => d.ordered > 0);
  const maximum = Math.max(...days.map(d => d.ordered));
  return <section className="activity-week" aria-label="Weekly restock activity">
    <div className="activity-week-summary"><h2>Restocks this week</h2>
      <p><strong>{days.reduce((sum,d) => sum + d.ordered, 0)}</strong> units ordered</p>
      <small>{orders.length} accepted restocks · {days.filter(d => d.answer !== null).length} seller question</small>
    </div>
    <div className="activity-plot" role="group" aria-label="Units ordered per day. Select a day to inspect it.">
      {days.map(d => <button key={d.date} aria-label={dateLabel(d) + ', ' + units(d.ordered) + ' ordered'}
        aria-pressed={d === day} onClick={() => select(d)}>
        <b>{d.ordered}</b><i style={{height:Math.max(2, d.ordered / maximum * 36)}}/><small>{dateLabel(d)}</small>
      </button>)}
    </div>
  </section>;
}

function ReviewDetails({day}) {
  return <ol className="activity-facts">{reviewFacts(day).map(fact => <li key={fact.label}>
    <small>{fact.label}</small><div><strong>{fact.value}</strong><p>{fact.detail}</p></div>
  </li>)}</ol>;
}

function Status({day}) {
  return <span className={'activity-status' + (day.ordered ? ' accepted' : '')}>{day.ordered ? 'Accepted' : 'Skipped'}</span>;
}

export function ActivityInspector({day, select}) {
  return <>
    <WeeklyActivity day={day} select={select}/>
    <div className="activity-split"><section className="activity-panel activity-history">
      <div className="activity-section-title"><h2>Decision history</h2><small>{days.length} reviews</small></div>
      <label className="activity-mobile-picker">Closing review<select value={day.date} onChange={e => select(days.find(d => d.date === e.target.value))}>
        {days.map(d => <option key={d.date} value={d.date}>{dateLabel(d)} · {orderTitle(d)}</option>)}</select></label>
      <div className="activity-history-list" role="group" aria-label="Select a closing review">{days.map(d => <button key={d.date}
        aria-pressed={day === d} onClick={() => select(d)}>
        <time dateTime={d.date}>{dateLabel(d)}</time><span><b>{orderTitle(d)}</b><small>{decision(d)}</small></span>
        <span aria-hidden="true" className="activity-chevron">›</span>
      </button>)}</div>
    </section>
    <section className="activity-panel activity-receipt" aria-label="Selected decision">
      <div className="activity-receipt-head"><div><small>{dateLabel(day,{weekday:'long',day:'numeric',month:'long'})} · SKU A</small>
        <h2>{orderTitle(day)}</h2></div><Status day={day}/></div>
      <ReviewDetails day={day}/>
    </section></div>
  </>;
}

export function ActivityLedger({day, select}) {
  return <section className="activity-panel activity-ledger">
    <div className="activity-section-title"><h2>Weekly decision ledger</h2><small>Quantities in units</small></div>
    <div className="activity-table-scroll"><table><thead><tr>{['Review date','At close','Stock gap','Ordered','Decision'].map(s => <th key={s} scope="col">{s}</th>)}</tr></thead>
      <tbody>{days.map(d => <React.Fragment key={d.date}><tr className={d === day ? 'current' : ''}>
        <th scope="row"><button onClick={() => select(d)} aria-pressed={d === day}>{dateLabel(d)}</button></th>
        <td>{d.closing}</td><td>{d.candidate ?? '—'}</td><td><b>{d.ordered}</b></td><td>{decision(d)}</td>
      </tr>{d === day && <tr><td colSpan="5" className="activity-row-detail"><ReviewDetails day={day}/></td></tr>}</React.Fragment>)}</tbody>
    </table></div>
  </section>;
}

export function ActivityWalkthrough({day, select}) {
  const index = days.indexOf(day);
  return <section className="activity-walk">
    <div className="activity-days" role="group" aria-label="Choose a daily walkthrough">{days.map(d =>
      <button key={d.date} onClick={() => select(d)} aria-pressed={d === day}>
        <small>{dateLabel(d,{weekday:'short'})}</small><b>{dateLabel(d)}</b>
      </button>)}</div>
    <div className="activity-walk-title"><div><small>Closing review · SKU A</small><h2>{orderTitle(day)}</h2></div><Status day={day}/></div>
    <ol className="activity-stages">{reviewFacts(day).map(fact => <li key={fact.label}><h3>{fact.label}</h3>
      <strong>{fact.value}</strong><p>{fact.detail}</p></li>)}</ol>
    <div className="activity-stepper"><button disabled={!index} onClick={() => select(days[index-1])}>← Previous day</button>
      <small>Day {index+1} of {days.length}</small><button disabled={index === days.length-1} onClick={() => select(days[index+1])}>Next day →</button></div>
  </section>;
}

const variants = {
  A:{name:'History & detail', view:ActivityInspector},
  B:{name:'Weekly ledger', view:ActivityLedger},
  C:{name:'Decision walkthrough', view:ActivityWalkthrough}
};

export default function AgentActivityPrototype({params, onNavigate}) {
  const variant = Object.hasOwn(variants,params.get('variant')) ? params.get('variant') : 'A';
  const day = days.find(d => d.date === params.get('review')) ?? days[2];
  const Layout = variants[variant].view;
  function update(key, value) {
    const next = new URLSearchParams(params);
    next.set(key, value);
    const hash = '#/model?' + next;
    history.replaceState(null, '', hash);
    onNavigate(hash);
  }
  return <main className="agent-activity">
    <div className="activity-title"><div><h1>Agent activity</h1><p>Daily stock decisions and orders for SKU A.</p></div>
      <div className="activity-source"><b>Recorded simulation</b><span>1–7 December 2026</span></div>
    </div>
    <Layout day={day} select={d => update('review',d.date)}/>
    <PrototypeSwitcher variants={variants} current={variant} onChange={v => update('variant',v)}/>
  </main>;
}
