import React, {useEffect, useState} from 'react';
import {sellers} from './sellers';
import {makeWorld, policies, simulate} from './simulation';

const art = ['household', 'beauty', 'accessories'];
const paths = {
  box: 'M3 7 12 2l9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M7.5 4.5l9 5',
  search: 'M16 16l5 5 M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  arrow: 'M4 12h15 M14 6l6 6-6 6',
  shop: 'M3 10l2-6h14l2 6 M4 12v8h16v-8 M9 20v-6h6v6 M3 10q2 5 5 0 2 5 4 0 3 5 5 0 2 4 4 0',
  chart: 'M3 3v18h18 M7 15l4-5 4 2 6-8',
  calendar: 'M3 5h18v16H3z M7 3v4 M17 3v4 M3 10h18 M7 14h3 M14 14h3',
  layers: 'M2 8l10-5 10 5-10 5z M2 12l10 5 10-5 M2 16l10 5 10-5',
  trace: 'M5 6h14 M5 12h14 M5 18h14 M9 3v6 M15 9v6 M10 15v6',
  pin: 'M12 22s8-7 8-13a8 8 0 1 0-16 0c0 6 8 13 8 13z M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0'
};
function Icon({name}) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}
function inventory(shop, sku) {
  return '#/inventory?shop=' + shop + (sku ? '&sku=' + encodeURIComponent(sku) : '');
}
export function SellerHeader({page,shop}) {
  const links = [
    ['Dashboard','#/?shop='+shop,!page || page==='/'],
    ['Inventory',inventory(shop),page==='/inventory'],
    ['Evaluations','#/comparison',page==='/comparison' || page?.startsWith('/evaluation')],
    ['Settings','#/dashboard',page==='/dashboard']
  ];
  return <header className="market-header"><div className="seller-bar">
    <a className="market-brand" href="#/" aria-label="StockerAI home"><Icon name="box"/>StockerAI</a>
    <span className="centre-label">Seller Centre</span>
    <nav aria-label="Seller navigation">{links.map(([label,href,active])=>
      <a key={label} href={href} aria-current={active?'page':undefined}>{label}</a>)}</nav>
  </div></header>;
}

const dateLabel = value => new Date(value+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
const total = (rows,key) => rows.reduce((sum,row)=>sum+row[key],0);

export function SellerHome({shop,settings}) {
  const seller = sellers[shop];
  const [days,setDays] = useState(null);
  const [error,setError] = useState('');
  const [period,setPeriod] = useState(7);
  const [selection,setSelection] = useState(null);
  useEffect(()=>{
    let current = true;
    const world = makeWorld(seller.fixture,1);
    simulate(seller.fixture,world,policies.fixed,undefined,settings)
      .then(result=>{if(current) setDays(result);})
      .catch(reason=>{if(current) setError(reason.message);});
    return ()=>{current=false;};
  },[seller,settings]);

  const windowDays = days?.slice(-period) || [];
  const day = windowDays.find(item=>item.date===selection) || windowDays.at(-1);
  const dailySales = windowDays.map(item=>total(item.rows,'sold'));
  const peak = Math.max(1,...dailySales);
  const inventoryUrl = day && (inventory(shop)+'&date='+day.date);
  return <main className="seller-dash">
    <div className="dash-title"><div><h1>Shop overview</h1><p>{seller.category} · {seller.place}</p></div>
      <label>Active shop<select value={shop} onChange={event=>{location.hash='/?shop='+event.target.value;}}>
        {sellers.map((entry,index)=><option key={entry.name} value={index}>{entry.name}</option>)}</select></label></div>
    {error ? <p role="alert">{error}</p> : !day ? <p role="status">Loading shop activity…</p> : <>
      <div className="dash-date"><Icon name="calendar"/><span>Simulated trading day · <strong>{dateLabel(day.date)} {day.date.slice(0,4)}</strong></span></div>
      <dl className="dash-stats">{[
        ['box','Stock at close',total(day.rows,'remaining'),'units available'],
        ['chart','Units sold',total(day.rows,'sold'),'units sold this day'],
        ['layers','Restock orders',total(day.rows,'order'),'units ordered'],
        ['shop','Listings to review',day.rows.filter(row=>row.paused || row.remaining===0).length,'paused or sold out']
      ].map(([icon,label,value,note])=><div key={label}><dt><Icon name={icon}/>{label}</dt><dd>{value}</dd><small>{note}</small></div>)}</dl>
      <div className="dash-columns">
        <section className="dash-card"><div className="dash-heading"><h2>Sales activity</h2>
          <div role="group" aria-label="Sales period" className="dash-toggle">{[7,14].map(value=>
            <button key={value} aria-pressed={period===value} onClick={()=>setPeriod(value)}>{value} days</button>)}</div></div>
          <p>{dailySales.reduce((sum,value)=>sum+value,0)} units sold · {dateLabel(windowDays[0].date)} – {dateLabel(windowDays.at(-1).date)}</p>
          <div className="sales-bars" role="group" aria-label="Select a trading day">{windowDays.map((entry,index)=>
            <button key={entry.date} aria-label={dateLabel(entry.date)+', '+dailySales[index]+' units sold'} aria-pressed={entry.date===day.date}
              onClick={()=>setSelection(entry.date)}><span>{dailySales[index]}</span><i style={{height:Math.max(2,80*dailySales[index]/peak)+'px'}}/></button>)}</div>
          <div className="dash-axis"><span>{dateLabel(windowDays[0].date)}</span><span>Select a day to inspect stock</span><span>{dateLabel(windowDays.at(-1).date)}</span></div>
        </section>
        <section className="dash-card shop-profile"><img src={'/catalog/'+art[shop]+'.webp'} alt=""/><div><h2>{seller.name}</h2>
          <p>{seller.place} · {seller.items.length} products</p><a href={inventoryUrl}>Open inventory <Icon name="arrow"/></a></div>
        </section>
      </div>
      <section className="dash-card dash-sheet"><div className="dash-heading"><h2>Product stock</h2><span>{dateLabel(day.date)} · Closing balance</span></div>
        <div className="dash-scroll"><table><thead><tr><th scope="col">Product</th><th scope="col">Sold</th><th scope="col">At close</th><th scope="col">Listing status</th></tr></thead>
        <tbody>{day.rows.map((row,i)=><tr key={row.id}><th scope="row"><a href={inventoryUrl+'&sku='+encodeURIComponent(row.id)}>{seller.items[i]} <Icon name="arrow"/></a></th>
          <td>{row.sold}</td><td>{row.remaining}</td><td><span className={row.paused || !row.remaining?'status-attention':'status-available'}>{row.paused?'Paused':row.remaining?'In stock':'Sold out'}</span></td></tr>)}</tbody></table></div>
      </section>
      <div className="dash-footer"><span>Fixed reorder point · Seed 1</span><a href="#/model">Open live comparison →</a></div>
    </>}
  </main>;
}

export function Catalog({query}) {
  const term = query.trim().toLowerCase();
  const groups = sellers.map((s,i)=>{
    const shopMatches = [s.name,s.place,s.category].some(v=>v.toLowerCase().includes(term));
    const items = s.items.map((name,j)=>({name,id:s.fixture.skus[j].id}))
      .filter(item=>shopMatches || item.name.toLowerCase().includes(term) || ('sku '+item.id).toLowerCase()===term);
    return {seller:s,index:i,items};
  }).filter(g=>g.items.length);
  const count = groups.reduce((sum,g)=>sum+g.items.length,0);
  return <main className="market-home market-catalog"><a href="#/">Seller Centre</a>
    <h1>{query ? 'Search results' : 'Shop directory'}</h1>
    <p>{count} {count===1?'product':'products'}{query && <> matching “{query}”</>}</p>
    {groups.map(({seller,index,items})=><section key={seller.name}><div className="catalog-shop">
      <img src={'/catalog/'+art[index]+'.webp'} alt="" width="76" height="76"/>
      <div><h2>{seller.name}</h2><span>{seller.category} · {seller.place}</span></div></div>
      <ul>{items.map(item=><li key={item.id}><a href={inventory(index,item.id)}><span>{item.name} <small>SKU {item.id}</small></span><Icon name="arrow"/></a></li>)}</ul></section>)}
    {!count && <a className="market-cta" href="#/search">Browse all products <Icon name="arrow"/></a>}
  </main>;
}
