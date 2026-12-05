import React, {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import Stockroom from './Stockroom';
import ModelRoom from './ModelRoom';
import SupplierWeek from './SupplierWeek';
import Merchant from './Merchant';
import {readSettings} from './settings';
import './style.css';

import Comparison from './Comparison';
import RunScore from './RunScore';
import CampaignReplay from './CampaignReplay';
import PolicyTrace from './PolicyTrace';
import './evaluation.css';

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
  const dashboard = route === '#/dashboard';
  const sandbox = route === '#/model/sandbox';
  const model = route === '#/model' || sandbox;
  const report = reports.find(item => '#' + item.path === route);
  const ReportPage = report?.page;
  const pageName = report?.label ?? (dashboard ? 'Management settings' : sandbox ? 'Model sandbox' : model ? 'Live comparison' : 'Inventory simulator');
  useEffect(() => { document.title = pageName + ' · StockerAI'; }, [pageName]);
  return <div className="workspace"><aside className="rail">
    <a className="brand" href="#/" aria-label="StockerAI home"><img src="./stockerai.svg" width="34" height="34" alt=""/><b>StockerAI</b></a>
    <nav aria-label="Workspace">{[['#/','Inventory','category',!model && !dashboard && !report],['#/model','Live comparison','chart',model],['#/dashboard','Management','setting',dashboard],['#/comparison','Evaluations','chart',Boolean(report)]].map(([href,label,icon,current])=>
      <a key={href} href={href} aria-current={current?'page':undefined}><img src={'./nav-'+icon+'.svg'} alt=""/>{label}</a>)}</nav>
    <div className="rail-footer"><strong>{settings.name || 'Seller Centre'}</strong><small>Malaysia · MYR</small></div>
    </aside>
    {report ? <div className="reports"><nav className="report-links" aria-label="Evaluation reports">
      {reports.map(item=><a key={item.path} href={'#'+item.path} aria-current={item===report?'page':undefined}>{item.label}</a>)}
    </nav><ReportPage/></div> : dashboard ? <Merchant settings={settings} onSave={setSettings}/> : sandbox ? <ModelRoom settings={settings}/> : model ? <SupplierWeek/> : <Stockroom settings={settings}/>}</div>;
}
createRoot(document.getElementById('root')).render(<App/>);
