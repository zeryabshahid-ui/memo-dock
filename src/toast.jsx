import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { stripHtml } from './utils/themes';
import { IconBell } from './components/Icons';
import './desktop.css';

function Toast() {
  const [note, setNote] = useState(null);

  useEffect(() => {
    window.childAPI.getPayload().then((p) => p?.note && setNote(p.note));
  }, []);

  const resolve = (action, minutes) =>
    window.childAPI.resolveToast(action, minutes);

  return (
    <div className="toast" onClick={() => window.childAPI.focusNote()}>
      <div className="toast-icon"><IconBell size={18} /></div>
      <div className="toast-content">
        <div className="toast-label">REMINDER</div>
        <strong>{note?.title || 'A note needs your attention'}</strong>
        <p>{stripHtml(note?.html || '') || 'Open the note to see the details.'}</p>
        <div className="toast-buttons" onClick={(e) => e.stopPropagation()}>
          <button onClick={() => resolve('snooze', 5)}>Snooze 5m</button>
          <button onClick={() => resolve('snooze', 60)}>1 hour</button>
          <button onClick={() => resolve('snooze', 1440)}>Tomorrow</button>
          <button className="toast-dismiss" onClick={() => resolve('dismiss')}>Dismiss</button>
        </div>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<Toast />);
