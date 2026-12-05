import React, {useEffect, useId, useRef, useState} from 'react';

export function InfoTip({label, children}) {
  const id = useId();
  const [position,setPosition] = useState(null);
  const anchor = useRef(null);
  const open = position !== null;
  function show() {
    const box = anchor.current.getBoundingClientRect();
    const width = Math.min(260, window.innerWidth - 24);
    setPosition({width, left:Math.max(12, Math.min(box.left, window.innerWidth - width - 12)),
      ...(window.innerHeight - box.bottom >= 140 ? {top:box.bottom + 5} : {bottom:window.innerHeight - box.top + 5})});
  }
  useEffect(() => {
    if (!open) return;
    const close = () => setPosition(null);
    const outside = e => {if (!anchor.current?.contains(e.target)) close();};
    document.addEventListener('pointerdown',outside);
    window.addEventListener('resize',close);
    window.addEventListener('scroll',close,true);
    return () => {
      document.removeEventListener('pointerdown',outside);
      window.removeEventListener('resize',close);
      window.removeEventListener('scroll',close,true);
    };
  }, [open]);
  return <span className="week-hint" ref={anchor}
    onPointerEnter={e => {if (e.pointerType === 'mouse') show();}}
    onPointerLeave={e => {if (e.pointerType === 'mouse') setPosition(null);}}
    onBlur={() => setPosition(null)} onKeyDown={e => {if (e.key === 'Escape') setPosition(null);}}>
    <button type="button" aria-label={label} aria-expanded={open} aria-describedby={open ? id : undefined}
      onFocus={e => {if (e.target.matches(':focus-visible')) show();}}
      onClick={show}>ⓘ</button>
    {open && <span className="week-hint-text" role="tooltip" id={id} style={position}>{children}</span>}
  </span>;
}

const colors = {blue:'#30609b', green:'#13715e', orange:'#a34c20', violet:'#7652a1'};
const formatNumber = new Intl.NumberFormat('en-MY', {maximumFractionDigits:2});
const money = new Intl.NumberFormat('en-MY', {style:'currency',currency:'MYR'});
const x = (i, count) => (3 + 94 * i / (count - 1)) + '%';

export function Plot({label, unit, series, index, count, ceiling, children, events = [], days, note}) {
  const annotated = events.length > 0;
  const bottom = annotated ? 62 : 90;
  const y = value => (bottom - (bottom - 8) * value / ceiling) + '%';
  const description = series.map(line => line.name + ': ' + line.values.slice(0,index+1)
    .map(v => v == null ? 'unavailable' : formatNumber.format(v)).join(', '));
  if (annotated) {
    for (const event of events) {
      description.push(event.name + ': ' + event.value);
      event.marks.slice(0,index+1).forEach((mark,i) => {
        if (mark != null) description.push(days[i].date + ' ' + event.name + ' ' + mark);
      });
    }
  }
  return <figure className={'week-plot' + (annotated ? ' week-performance' : '')}>
    <figcaption className="week-plot-head"><b>{label}</b><small>{unit}</small>{children}</figcaption>
    <ul className="week-series">{series.map(line => <li key={line.name}>
      <i style={{borderColor:line.color, borderTopStyle:line.dashed ? 'dashed' : 'solid'}}/>
      {line.name} <b>{line.values[index] == null ? '—' : (line.format ?? formatNumber).format(line.values[index])}</b>
    </li>)}{events.map(event => <li key={event.name}>
      <i className="week-event-key" style={{background:event.color}}/>{event.name} <b>{event.value}</b>
    </li>)}</ul>
    <div className="week-plot-body">
      <span className="week-scale" aria-hidden="true"><span style={{top:y(ceiling)}}>{ceiling}</span><span style={{top:y(0)}}>0</span></span>
      <svg role="img" aria-label={label + ' through day ' + (index + 1) + '. ' + description.join('. ')}>
        {[0,ceiling/2,ceiling].map(tick => <line key={tick} x1="3%" x2="97%" y1={y(tick)} y2={y(tick)} stroke="#dce3e8"/>)}
        <line x1={x(index,count)} x2={x(index,count)} y1="4%" y2="96%" stroke="#8996a3" strokeDasharray="2 3"/>
        {series.map(line => <g key={line.name} stroke={line.color}>
          {line.values.slice(0,index+1).map((value,i) => value == null ? null : <g key={i}>
            {i > 0 && line.values[i-1] != null && <line x1={x(i-1,count)} y1={y(line.values[i-1])}
              x2={x(i,count)} y2={y(value)} strokeWidth="2.5" strokeDasharray={line.dashed ? '5 4' : undefined}/>}
            <circle cx={x(i,count)} cy={y(value)} r={i === index ? 3.6 : 2.1} fill={line.dashed ? 'white' : line.color}/>
          </g>)}
        </g>)}
        {events.map((event,row) => <g key={event.name} fill={event.color}>
          {event.marks.slice(0,index+1).map((mark,i) => mark == null ? null :
            <g key={i}><circle cx={x(i,count)} cy={row ? '92%' : '77%'} r="3"/>
              <text x={x(i,count)} y={row ? '92%' : '77%'} dx={i === count-1 ? -6 : 6} dy="3"
                textAnchor={i === count-1 ? 'end' : 'start'}>{mark}</text></g>)}
        </g>)}
      </svg>
    </div>
    {days && <div className="week-chart-dates" aria-hidden="true">{[0,Math.floor((count-1)/2),count-1].map(i =>
      <span key={i}>{Number(days[i].date.slice(-2))} Dec</span>)}</div>}
    {note && <p className="week-forecast">{note}</p>}
  </figure>;
}

function PerformancePlot({days,index,ceiling}) {
  const day = days[index];
  const repeats = days.map((d,i) => d.repeats - (days[i-1]?.repeats ?? 0));
  const percent = value => formatNumber.format(100*value) + '%';
  const events = [
    {name:'Repeat questions',color:colors.violet,value:String(day.repeats),
      marks:repeats.map(n => n > 0 ? '+' + n : null)},
    {name:'7-day non-fulfilment',color:colors.blue,value:day.nfr == null ? day.windowStatus : percent(day.nfr),
      marks:days.map((d,i) => {
        if (d.nfr === days[i-1]?.nfr && d.windowStatus === days[i-1]?.windowStatus) return null;
        if (d.nfr != null) return percent(d.nfr);
        return d.orders === 0 ? 'N/A' : null;
      })},
  ];
  return <Plot label="Performance" unit="cumulative RM" days={days} index={index} count={days.length} ceiling={ceiling}
    series={[{name:'Seller profit',color:colors.green,format:money,values:days.map(d=>Number(d.profit))},
      {name:'Stock decision cost',color:colors.orange,format:money,values:days.map(d=>Number(d.cost))}]} events={events}>
    <InfoTip label="How to read performance">The lines show profit and cost in ringgit. Purple markers show new repeat questions. Blue markers show the first scored seven-day rate and later changes. N/A means the window had no orders. The guardrail is below 10%.</InfoTip>
  </Plot>;
}

export default function WeekChart({days,index,judgeDemand,scales,safetyStock}) {
  const demand = [{name:'Observed sales',color:colors.blue,values:days.map(d=>d.sold)},
    {name:'Agent forecast',color:colors.violet,values:days.map((_d,i)=>days[i-1]?.closingEstimate ?? null)},
    {name:'Simulated demand (judge only)',color:colors.orange,values:judgeDemand,dashed:true}];
  const today = days[index];
  const common = {days,index,count:days.length};
  return <>
    <Plot {...common} label="Inventory" unit="units" ceiling={scales.inventory} series={[
      {name:'Sold',color:colors.blue,values:days.map(d=>d.sold)},
      {name:'At close',color:colors.green,values:days.map(d=>d.closing)},
      {name:'Ordered',color:colors.orange,values:days.map(d=>d.ordered)},
      {name:'Safety-stock target',color:colors.violet,values:days.map(()=>safetyStock),dashed:true}]}>
      <InfoTip label="How the stock target works">At close, the agent aims to cover tomorrow’s forecast and keep {safetyStock} extra units. Stock already on hand counts toward the target. The supplier can limit the order.</InfoTip>
    </Plot>
    <Plot {...common} label="Demand" unit="units per day" ceiling={scales.demand} series={demand}
      note={index < days.length-1 && (today.closingEstimate == null ? 'Next forecast unavailable' :
        `${Number(days[index+1].date.slice(-2))} Dec forecast · ${formatNumber.format(today.closingEstimate)} units${today.fromSellout ? ' · based on a sellout' : ''}`)}>
      <InfoTip label="What the agent knew">The agent forecast each day at the previous close. Day one has no prior forecast. The orange line shows how many units buyers wanted. Only the judge sees it. Observed sales can fall short when the shelf sells out.</InfoTip>
    </Plot>
    <PerformancePlot days={days} index={index} ceiling={scales.money}/>
  </>;
}
