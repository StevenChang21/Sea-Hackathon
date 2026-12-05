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
const x = (i, count) => (2 + 96 * i / (count - 1)) + '%';

export function Plot({label, unit, series, index, count, ceiling, children}) {
  const y = value => (90 - 80 * value / ceiling) + '%';
  return <div className="week-plot">
    <div className="week-plot-head"><h4>{label} <small>{unit}</small></h4>{children}</div>
    <ul className="week-series">{series.map(line => <li key={line.name}>
      <i style={{borderColor:line.color, borderTopStyle:line.dashed ? 'dashed' : 'solid'}}/>
      {line.name} <b>{line.values[index] == null ? '—' : formatNumber.format(line.values[index])}</b>
    </li>)}</ul>
    <div className="week-plot-body">
      <span className="week-scale" aria-hidden="true"><span>{ceiling}</span><span>0</span></span>
      <svg role="img" aria-label={label + ' through day ' + (index + 1) + '. ' + series.map(s =>
        s.name + ': ' + s.values.slice(0,index+1).map(v => v == null ? 'unavailable' : formatNumber.format(v)).join(', ')).join('. ')}>
        {[0,ceiling/2,ceiling].map(tick => <line key={tick} x1="2%" x2="98%" y1={y(tick)} y2={y(tick)} stroke="#dce3e8"/>)}
        <line x1={x(index,count)} x2={x(index,count)} y1="4%" y2="95%" stroke="#8996a3" strokeDasharray="2 3"/>
        {series.map(line => <g key={line.name} stroke={line.color}>
          {line.values.slice(0,index+1).map((value,i) => value == null ? null : <g key={i}>
            {i > 0 && line.values[i-1] != null && <line x1={x(i-1,count)} y1={y(line.values[i-1])}
              x2={x(i,count)} y2={y(value)} strokeWidth="2.5" strokeDasharray={line.dashed ? '5 4' : undefined}/>}
            <circle cx={x(i,count)} cy={y(value)} r={i === index ? 3.6 : 2.1} fill={line.dashed ? 'white' : line.color}/>
          </g>)}
        </g>)}
      </svg>
    </div>
  </div>;
}

export default function WeekChart({week,index}) {
  const [reveal,setReveal] = useState(false);
  const count = week.control.length;
  function arms(name, color, read) {
    const values = week.context.map(read);
    const control = week.control.map(read);
    if (values.slice(0,index+1).every((v,i) => v === control[i])) return [{name,color,values}];
    return [{name:name + ' · Our agent',color,values},
      {name:name + ' · Control',color,values:control,dashed:true}];
  }
  const demand = [...arms('Observed sales',colors.blue,day => day.sold),
    ...arms('Prior estimate',colors.violet,(_day,i,days) => days[i-1]?.closingEstimate ?? null)];
  if (reveal) demand.push({name:'Simulated demand', color:colors.orange, values:week.judgeDemand});
  const common = {index,count};
  const dates = <div className="week-chart-dates" aria-hidden="true">{week.control.map(day =>
    <span key={day.date}>{Number(day.date.slice(-2))} Dec</span>)}</div>;
  return <figure className="week-graph" aria-label="Inventory, demand and performance over seven days">
    <figcaption>Inventory &amp; demand <InfoTip label="About the replay graph">
      Each point is a daily value through the selected date. When both agents have the same history for a metric, they share a line. Where they differ, Control is dashed and Our agent is solid.
    </InfoTip></figcaption>
    <Plot {...common} label="Inventory" unit="units" ceiling={60} series={[
      ...arms('Sold',colors.blue,d => d.sold), ...arms('At close',colors.green,d => d.closing),
      ...arms('Ordered',colors.orange,d => d.ordered)]}/>
    <Plot {...common} label="Demand" unit="units per day" ceiling={60} series={demand}>
      <label className="week-reveal"><input type="checkbox" checked={reveal}
        onChange={e => setReveal(e.target.checked)}/>Reveal simulated demand</label>
      <InfoTip label="How agents estimate demand">The estimate plotted for a date comes from the previous closing review, using eligible sales observations available to that agent. A sellout makes observed sales a lower bound. Only the judge can reveal the simulator’s buyer counts.</InfoTip>
    </Plot>
    {dates}
    <h3>Performance</h3>
    <Plot {...common} label="Financial results" unit="cumulative RM" ceiling={800} series={[
      ...arms('Seller profit',colors.green,d => Number(d.profit)),
      ...arms('Stock decision cost',colors.orange,d => Number(d.cost))]}/>
    <Plot {...common} label="Repeated seller questions" unit="cumulative count" ceiling={2}
      series={arms('Repeats',colors.violet,d => d.repeats)}/>
    <Plot {...common} label="7-day non-fulfilment" unit="%" ceiling={10}
      series={arms('Rate',colors.blue,d => d.nfr == null ? null : 100*d.nfr)}>
      <small>{week.control[index].windowStatus}</small>
    </Plot>
    {dates}
  </figure>;
}
