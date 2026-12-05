import React, {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import Stockroom from './Stockroom';
import ModelRoom from './ModelRoom';
import './style.css';

function App() {
  const [route, setRoute] = useState(location.hash);
  useEffect(() => {
    const navigate = () => {setRoute(location.hash); window.scrollTo(0,0);};
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);
  const model = route === '#/model';
  return <><header><div className="brand"><img src="./nadi.svg" width="39" height="39" alt=""/><b className="wordmark">Nadi</b></div><span>Malaysia · Seller Centre</span></header>
    <nav aria-label="Simulator pages"><div><a aria-current={!model?'page':undefined} href="#/">Baseline simulator</a><a aria-current={model?'page':undefined} href="#/model">Live comparison</a></div></nav>
    {model ? <ModelRoom/> : <Stockroom/>}</>;
}
createRoot(document.getElementById('root')).render(<App/>);
