import React, {useState} from 'react';
import './demandStock.css';

export default function DemandStockChart({series, seller, step, seek, formatDate}) {
  const [product, setProduct] = useState(0);
  const rows = series.map(day => day.rows[product]);
  const row = rows[step];
  const last = rows.length - 1;
  const peak = Math.max(...rows.map(r => Math.max(r.demand, r.closingStock)));
  const top = Math.max(4, Math.ceil(peak / 4) * 4);
  const x = i => 100 * i / Math.max(1, last);
  const y = units => 98 - 96 * units / top;
  const stockLine = rows.map((r, i) => x(i) + ',' + y(r.closingStock)).join(' ');
  const demandBars = rows.map((r, i) => 'M' + x(i) + ',98V' + y(r.demand)).join(' ');
  const date = formatDate(series[step].date);
  const reading = date + ': ' + row.demand + ' wanted, ' + row.sold + ' sold, ' + row.closingStock + ' left on the shelf';

  function pickDay(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    seek(Math.max(0, Math.min(last, Math.round(last * (event.clientX - bounds.left) / bounds.width))));
  }

  return <section className="panel demand-stock" id="demand-and-stock" aria-labelledby="demand-stock-title">
    <div className="heading"><div><h2 id="demand-stock-title">Demand and stock</h2>
      <p>Demand counts the items people wanted to buy. Closing stock counts the items left on the shelf at the end of the day.</p></div>
      <label>Product<select value={product} onChange={e => setProduct(Number(e.target.value))}>
        {seller.items.map((name, i) => <option key={name} value={i}>{name}</option>)}</select></label></div>
    <div className="stock-legend"><span><i/>Daily demand</span><span><i/>Closing stock</span><small>Units</small></div>
    <div className="stock-plot"><div className="stock-scale" aria-hidden="true">
      {[top,top/2,0].map(n => <span key={n} style={{top:y(n)+'%'}}>{n}</span>)}</div>
      <svg role="img" aria-label={seller.items[product]+' daily demand and closing stock. '+reading} viewBox="0 0 100 100" preserveAspectRatio="none" onClick={pickDay}>
        {[top,top/2,0].map(n => <line key={n} x1="0" x2="100" y1={y(n)} y2={y(n)} stroke="#dce1e2" strokeDasharray="3 4" vectorEffect="non-scaling-stroke"/>)}
        <path d={demandBars} fill="none" stroke="#207aaa" strokeWidth={65/rows.length}/>
        <polyline points={stockLine} fill="none" stroke="#263a3b" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
        <line x1={x(step)} x2={x(step)} y1="0" y2="100" stroke="#805926" strokeDasharray="4 3" vectorEffect="non-scaling-stroke"/>
      </svg>
      <div className="stock-dates"><span>{formatDate(series[0].date)}</span><span>{formatDate(series[Math.floor(last/2)].date)}</span><span>{formatDate(series[last].date)}</span></div>
    </div>
    <label className="timeline">Replay day {step+1} of {series.length} · {date}
      <input type="range" aria-label="Replay day" aria-valuetext={'Day '+(step+1)+', '+reading} min="1" max={series.length} value={step+1} onChange={e=>seek(Number(e.target.value)-1)}/></label>
    <p className="stock-reading"><strong>{row.demand}</strong> wanted · <strong>{row.sold}</strong> sold · <strong>{row.closingStock}</strong> left on the shelf{row.paused && ' · Listing paused'}</p>
  </section>;
}
