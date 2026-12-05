import React, {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import Stockroom from './Stockroom';
import ModelRoom from './ModelRoom';
import Merchant from './Merchant';
import {readSettings} from './settings';
import './style.css';

function App() {
  const [route, setRoute] = useState(location.hash);
  useEffect(() => {
    const navigate = () => {setRoute(location.hash); window.scrollTo(0,0);};
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);
  const [settings,setSettings] = useState(readSettings);
  const dashboard = route === '#/dashboard';
  const model = route === '#/model';
  return <div className="workspace"><aside className="rail">
    <a className="brand" href="#/" aria-label="StockerAI home"><img src="./stockerai.svg" width="34" height="34" alt=""/><b>StockerAI</b></a>
    <nav aria-label="Workspace">{[['#/','Inventory','category',!model && !dashboard],['#/model','Live comparison','chart',model],['#/dashboard','Management','setting',dashboard]].map(([href,label,icon,current])=>
      <a key={href} href={href} aria-current={current?'page':undefined}><img src={'./nav-'+icon+'.svg'} alt=""/>{label}</a>)}</nav>
    <div className="rail-footer"><strong>{settings.name || 'Seller Centre'}</strong><small>Malaysia · MYR</small></div>
    </aside>
    {dashboard ? <Merchant settings={settings} onSave={setSettings}/> : model ? <ModelRoom settings={settings}/> : <Stockroom settings={settings}/>}</div>;
}
createRoot(document.getElementById('root')).render(<App/>);
