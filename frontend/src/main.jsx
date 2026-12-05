import React, {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import Stockroom from './Stockroom';
import ModelRoom from './ModelRoom';
import SupplierWeek from './SupplierWeek';
import Merchant from './Merchant';
import {readSettings} from './settings';
import {sellers} from './sellers';
import './style.css';

import Comparison from './Comparison';
import RunScore from './RunScore';
import CampaignReplay from './CampaignReplay';
import PolicyTrace from './PolicyTrace';
import './evaluation.css';
import {SellerHeader, SellerHome, Catalog} from './SellerCentre';
import {sellerLink} from './sellerNavigation';
import './market.css';

const AgentActivityPrototype = import.meta.env.DEV && React.lazy(() => import('./AgentActivityPrototype'));

const reports = [
  {path:'/comparison', label:'Four-arm comparison', page:Comparison},
  {path:'/evaluation', label:'Single-run score', page:RunScore},
  {path:'/evaluation/replay', label:'Campaign replay', page:CampaignReplay},
  {path:'/evaluation/policy', label:'Policy trace', page:PolicyTrace}
];
const initialPath = location.pathname.replace(/\/$/, '');
if (reports.some(report => report.path === initialPath)) {
  history.replaceState(null, '', '/' + location.search + (location.hash || '#' + initialPath));
}

function App() {
  const [route, setRoute] = useState(location.hash);
  useEffect(() => {
    const navigate = event => {
      setRoute(location.hash);
      const path = url => new URL(url).hash.split('?')[0] || '#/';
      if (path(event.oldURL)!==path(event.newURL)) window.scrollTo(0,0);
    };
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);
  const [settings,setSettings] = useState(readSettings);
  const [settingsDraft,setSettingsDraft] = useState(settings);
  const [page, search] = route.slice(1).split('?');
  const params = new URLSearchParams(search);
  const home = !page || page === '/';
  const catalog = page === '/search';
  const dashboard = page === '/dashboard';
  const sandbox = page === '/model/sandbox';
  const model = page === '/model';
  const activity = import.meta.env.DEV && model && params.has('variant');
  const report = reports.find(item => item.path === page);
  const ReportPage = report?.page;
  const pageName = report?.label ?? (home ? 'Stock overview' : catalog ? 'Shop directory' : dashboard ? 'Shop settings' : sandbox ? 'Model sandbox' : activity ? 'Agent activity' : model ? 'Live comparison' : 'Inventory');
  useEffect(() => { document.title = pageName + ' · Reorder Lah'; }, [pageName]);
  const shop = sellersIndex(params.get('shop'),settings.seller);
  const initialPolicy = params.get('policy')==='fixed' ? 'fixed' : 'jordan';
  return <div className="workspace market-workspace">
    <SellerHeader activity={activity} page={page} shop={shop} overviewDate={params.get('date') || sellers[shop].fixture.horizon.end}/>
    {home ? <SellerHome key={shop} shop={shop} settings={settings} params={params}/> : catalog ? <Catalog query={params.get('q') || ''}/> : report ? <ReportPage><nav className="report-links" aria-label="Evaluation reports">
      {reports.map(item=><a key={item.path} href={sellerLink(item.path,shop)} aria-current={item===report?'page':undefined}>{item.label}</a>)}
    </nav></ReportPage> : dashboard ? <Merchant shop={shop} settings={settings} draft={settingsDraft} setDraft={setSettingsDraft} onSave={setSettings}/> : sandbox ? <ModelRoom settings={settings} shop={shop}/> : activity ? <React.Suspense fallback={<main>Loading agent activity…</main>}><AgentActivityPrototype params={params} onNavigate={setRoute}/></React.Suspense> : model ? <SupplierWeek shop={shop}/> :
      <Stockroom key={initialPolicy} initialPolicy={initialPolicy} settings={settings} shop={shop} initialDate={params.get('detailDate') || params.get('date')} selectedSku={params.get('sku')}/>}</div>;
}
function sellersIndex(value, fallback) {
  const index = Number(value);
  return value !== null && Number.isInteger(index) && sellers[index] ? index : fallback;
}
createRoot(document.getElementById('root')).render(<App/>);
