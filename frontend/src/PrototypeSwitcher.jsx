import React, {useEffect} from 'react';

export default function PrototypeSwitcher({variants, current, onChange}) {
  const keys = Object.keys(variants);
  function cycle(direction) {
    const index = (keys.indexOf(current) + direction + keys.length) % keys.length;
    onChange(keys[index]);
  }
  useEffect(() => {
    function onKey(event) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
          event.target.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        cycle(event.key === 'ArrowLeft' ? -1 : 1);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  if (!import.meta.env.DEV) return null;
  return <div className="prototype-switch" role="group" aria-label="Prototype layouts">
    <button aria-label="Previous layout" onClick={() => cycle(-1)}>←</button>
    <span aria-live="polite"><small>Prototype · Layout {current}</small>{variants[current].name}</span>
    <button aria-label="Next layout" onClick={() => cycle(1)}>→</button>
  </div>;
}
