import React,{useState} from 'react';
import {defaults,factors,normalize,guardedQuantity} from './settings';
import {sellers} from './sellers';

export default function Merchant({settings,onSave}) {
  const [draft,setDraft]=useState(settings),[notice,setNotice]=useState('');
  const seller=sellers[draft.seller];
  const change = (key,value) => {setDraft({...draft,[key]:value});setNotice('');};
  function save(event) {
    event.preventDefault();
    const next=normalize({...draft,name:draft.name.trim(),maxUnits:Number(draft.maxUnits)});
    try {localStorage.setItem('nadi.preferences',JSON.stringify(next));onSave(next);setDraft(next);setNotice('Settings saved on this device.');}
    catch {setNotice('This browser could not save your settings.');}
  }
  return <main className="merchant"><div className="merchant-head"><h1>User dashboard</h1><a href="#/model">Open live comparison</a></div>
    <div className="merchant-layout"><form onSubmit={save}><section><h2>User settings</h2><div className="field-row"><label>Display name<input maxLength="40" value={draft.name} onChange={e=>change('name',e.target.value)} placeholder="Your name"/></label>
    <label>Default seller<select value={draft.seller} onChange={e=>change('seller',+e.target.value)}>{sellers.map((s,i)=><option key={s.name} value={i}>{s.name}</option>)}</select></label></div></section>
    <section><h2>Model aggressiveness</h2><fieldset><legend>Order sizing</legend>{Object.entries(factors).map(([level,factor])=><label className="radio-line" key={level}><input type="radio" name="level" checked={draft.level===level} onChange={()=>change('level',level)}/><b>{level}</b><span>{factor*100}% of proposal</span></label>)}</fieldset></section>
    <section><h2>Order guardrails</h2><label>Maximum units per SKU order<input type="number" required min="0" max="999" step="1" value={draft.maxUnits} onChange={e=>change('maxUnits',e.target.value)}/></label>
    <label className="check-line"><input type="checkbox" checked={draft.holdPaused} onChange={e=>change('holdPaused',e.target.checked)}/>Hold restocks while a listing is paused</label></section>
    <div className="settings-actions"><button type="submit" className="primary">Save settings</button><button type="button" onClick={()=>{setDraft({...defaults});setNotice('Defaults selected. Save to apply.');}}>Restore defaults</button></div><p role="status">{notice}</p></form>
    <aside><h2>Order preview</h2><p>Example for an active listing with a 40-unit supplier cap.</p><dl>{[['Model proposal','20 units'],['After sizing',Math.round(20*factors[draft.level])+' units'],['After your limits',guardedQuantity(20,{history:[]},draft)+' units'],['Final order',Math.min(40,guardedQuantity(20,{history:[]},draft))+' units']].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl><h2>Seller profile</h2><p>{seller.name} · {seller.place}<br/>{seller.category}</p><p>{seller.items.join(' · ')}</p><small>Simulated seller. Saved preferences apply to new runs on this device.</small></aside></div></main>;
}
