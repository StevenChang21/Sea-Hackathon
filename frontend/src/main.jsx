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
  return <><header><div className="brand"><img src="./stockerai.svg" width="39" height="39" alt=""/><b className="wordmark">StockerAI</b></div><span>{settings.name || "Malaysia"} · Seller Centre</span></header>
    <nav aria-label="Simulator pages"><div><a aria-current={!model && !dashboard?'page':undefined} href="#/">Baseline simulator</a><a aria-current={model?'page':undefined} href="#/model">Live comparison</a><a aria-current={dashboard?"page":undefined} href="#/dashboard">Management</a></div></nav>
    {dashboard ? <Merchant settings={settings} onSave={setSettings}/> : model ? <ModelRoom settings={settings}/> : <Stockroom settings={settings}/>}</>;
}
createRoot(document.getElementById('root')).render(<App/>);
