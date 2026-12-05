import React from 'react';

export function DemandChart({day,target}) {
  const filled=day.demand ? 100*day.sold/day.demand : null;
  return <figure className="demand-chart"><figcaption>Demand fulfilled</figcaption>
    <div className="demand-ring" style={{'--filled':(filled ?? 0)+'%','--remainder':filled===null?'#edf0f6':'#ff69b4'}}>
      <strong>{filled===null?'—':filled.toFixed(1)+'%'}</strong>
    </div>
    <dl><div><dt><i className="filled-key"/>Units sold</dt><dd>{day.sold.toLocaleString()}</dd></div>
      <div><dt><i className="missed-key"/>Unfilled units</dt><dd>{(day.demand-day.sold).toLocaleString()}</dd></div></dl>
    <small>Fill-rate target ≥ {target}%</small></figure>;
}

const palette=['#3a36db','#df368d','#128567'];
const compact=new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1});
export function CostChart({runs,entries,selected,step,formatDate}) {
  const end=Math.max(1,step);
  const peak=Math.max(1,...entries.map(([key])=>runs[key][step].cost));
  const x=i=>2+96*i/end;
  const y=value=>96-92*value/peak;
  const points=key=>runs[key].slice(0,step+1).map((d,i)=>x(i)+','+y(d.cost)).join(' ');
  return <div className="cost-chart"><div className="chart-legend">{entries.map(([key,policy],i)=>
    <span key={key}><i style={{background:palette[i%3]}}/>{policy.label}<b>RM {Math.round(runs[key][step].cost).toLocaleString()}</b></span>)}</div>
    <div className="plot"><div className="plot-scale">{[peak,peak/2,0].map(v=><span key={v}>{compact.format(v)}</span>)}</div>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={'Cumulative policy costs in ringgit through '+runs[selected][step].date}>
      <defs><linearGradient id="cost-wash" x2="0" y2="1"><stop stopColor={palette[entries.findIndex(([key])=>key===selected)%3]} stopOpacity=".22"/><stop offset="1" stopColor="white" stopOpacity=".05"/></linearGradient></defs>
      {[4,50,96].map(v=><line key={v} x1="0" x2="100" y1={v} y2={v} stroke="#d7dfea" strokeDasharray="4 4" vectorEffect="non-scaling-stroke"/>)}
      <polygon points={'2,96 '+points(selected)+' '+x(step)+',96'} fill="url(#cost-wash)"/>
      {entries.map(([key],i)=><polyline key={key} points={points(key)} fill="none" stroke={palette[i%3]} strokeWidth={key===selected?3:2} vectorEffect="non-scaling-stroke"/>)}
    </svg>{entries.map(([key],i)=><i key={key} className="end-dot" style={{left:x(step)+'%',top:y(runs[key][step].cost)+'%',background:palette[i%3]}}/>)}</div>
    <div className="chart-dates"><span>{formatDate(runs[selected][0].date)}</span>{step>0 && <span>{formatDate(runs[selected][step].date)}</span>}</div></div>;
}
