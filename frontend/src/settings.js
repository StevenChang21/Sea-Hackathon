export const defaults = {name:'',seller:0,level:'Balanced',maxUnits:120,holdPaused:true};
export const factors = {Cautious:0.75,Balanced:1,Assertive:1.25};
export function normalize(value) {
  const s=value ?? {};
  return {
    name:typeof s.name==='string'?s.name.slice(0,40):'',
    seller:[0,1,2].includes(s.seller)?s.seller:0,
    level:Object.hasOwn(factors,s.level)?s.level:'Balanced',
    maxUnits:Number.isInteger(s.maxUnits)&&s.maxUnits>=0&&s.maxUnits<=999?s.maxUnits:120,
    holdPaused:typeof s.holdPaused==='boolean'?s.holdPaused:true
  };
}
export function readSettings() {
  try {return normalize(JSON.parse(localStorage.getItem('nadi.preferences')));}
  catch {return {...defaults};}
}
export function guardedQuantity(proposed, observation, settings) {
  if(settings.holdPaused && observation.history.at(-1)?.paused) return 0;
  return Math.min(settings.maxUnits,Math.round(proposed*factors[settings.level]));
}
