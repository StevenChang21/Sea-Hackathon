import React, {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import Stockroom from './Stockroom';
import ModelRoom from './ModelRoom';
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
import './market.css';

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
    const navigate = () => {setRoute(location.hash); window.scrollTo(0,0);};
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);
  const [settings,setSettings] = useState(readSettings);
  const [page, search] = route.slice(1).split('?');
  const params = new URLSearchParams(search);
  const home = !page || page === '/';
  const catalog = page === '/search';
  const dashboard = page === '/dashboard';
  const model = page === '/model';
  const report = reports.find(item => item.path === page);
  const ReportPage = report?.page;
  const pageName = report?.label ?? (home ? 'Seller Centre' : catalog ? 'Shop directory' : dashboard ? 'Management settings' : model ? 'Live comparison' : 'Inventory');
  useEffect(() => { document.title = pageName + ' · StockerAI'; }, [pageName]);
  const shop = sellersIndex(params.get('shop'),settings.seller);
  return <div className="workspace market-workspace">
    <SellerHeader page={page} shop={shop}/>
    {home ? <SellerHome key={shop} shop={shop} settings={settings}/> : catalog ? <Catalog query={params.get('q') || ''}/> : report ? <div className="reports"><nav className="report-links" aria-label="Evaluation reports">
      {reports.map(item=><a key={item.path} href={'#'+item.path} aria-current={item===report?'page':undefined}>{item.label}</a>)}
    </nav><ReportPage/></div> : dashboard ? <Merchant settings={settings} onSave={setSettings}/> : model ? <ModelRoom settings={settings}/> :
      <Stockroom key={route} settings={settings} initialShop={shop} initialDate={params.get('date')} selectedSku={params.get('sku')}/>}</div>;
}
function sellersIndex(value, fallback) {
  const index = Number(value);
  return value !== null && Number.isInteger(index) && sellers[index] ? index : fallback;
}
createRoot(document.getElementById('root')).render(<App/>);
