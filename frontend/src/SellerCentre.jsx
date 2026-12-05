import React, {useEffect, useState} from 'react';
import {sellers} from './sellers';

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
const tools = [
  ['box','Inventory','#/inventory'], ['calendar','Campaign replay','#/evaluation/replay'],
  ['chart','Live comparison','#/model'], ['layers','Run scores','#/evaluation'],
  ['trace','Policy trace','#/evaluation/policy'], ['shop','Shop settings','#/dashboard']
];

export function SellerHeader({query, name}) {
  const [term,setTerm] = useState(query);
  useEffect(() => setTerm(query),[query]);
  function search(event) {
    event.preventDefault();
    location.hash = '/search?q=' + encodeURIComponent(term.trim());
  }
  return <header className="market-header"><div className="market-width">
    <div className="utility-bar"><div><a href="#/">Seller Centre</a><a href="#/inventory">Inventory</a>
      <a href="#/comparison">Evaluations</a></div><div><span>Malaysia · MYR</span><a href="#/dashboard">{name || 'Shop settings'}</a></div></div>
    <div className="market-mast"><a className="market-brand" href="#/" aria-label="StockerAI home"><Icon name="box"/>StockerAI</a>
      <div className="market-search-area"><form role="search" onSubmit={search}>
        <input type="search" aria-label="Search products, shops or categories" placeholder="Search products, shops or categories"
          value={term} onChange={e=>setTerm(e.target.value)}/><button aria-label="Search"><Icon name="search"/></button>
      </form><div className="search-links">{sellers.map((s,i)=><a key={s.name} href={inventory(i)}>{s.category}</a>)}</div></div>
      <a className="my-shops" href="#/search" aria-label="Browse shops"><Icon name="shop"/><span>Shops</span></a>
    </div>
  </div></header>;
}

export function SellerHome() {
  return <main className="market-home">
    <section className="market-hero-grid" aria-label="Campaign and inventory tools">
      <div className="market-hero">
        <div className="market-hero-copy"><span className="campaign-date"><Icon name="calendar"/>December campaign</span>
          <h1>Plan your<br/><em>12.12 restock.</em></h1>
          <p>Review Seri Studio’s stock decisions ahead of the December campaign.</p>
          <a className="market-cta" href="#/inventory?shop=1&date=2026-12-02">Review campaign stock <Icon name="arrow"/></a>
        </div>
      </div>
      <div className="feature-stack">
        <a className="feature-tile feature-inventory" href="#/inventory"><Icon name="box"/>
          <span>Stock management</span><h2>Inventory overview</h2><b>Open inventory <Icon name="arrow"/></b></a>
        <a className="feature-tile feature-compare" href="#/comparison"><Icon name="chart"/>
          <span>Performance</span><h2>Compare stock policies</h2><b>View results <Icon name="arrow"/></b></a>
      </div>
    </section>
    <nav className="market-tools" aria-label="Seller tools">{tools.map(([icon,label,href])=>
      <a href={href} key={label}><i><Icon name={icon}/></i>{label}</a>)}</nav>
    <section aria-labelledby="shop-heading" className="market-shops">
      <div className="market-section-title"><div><h2 id="shop-heading">Shop by category</h2><p>{sellers.length} shops · {sellers.reduce((total,seller)=>total+seller.items.length,0)} products</p></div><a href="#/search">Browse all <Icon name="arrow"/></a></div>
      <div className="shop-grid">{sellers.map((s,i)=><a href={inventory(i)} key={s.name} className="shop-card">
        <img src={'/catalog/'+art[i]+'.webp'} alt="" width="220" height="220"/>
        <div><small>{s.name}</small><h3>{s.category}</h3><span><Icon name="pin"/>{s.place}</span></div><Icon name="arrow"/>
      </a>)}</div>
    </section>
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
