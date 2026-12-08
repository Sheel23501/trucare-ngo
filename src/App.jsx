import { useEffect, useState } from 'react';
import { Routes, Route } from 'react-router-dom';
import Landing from './pages/Landing.jsx';

// TruCare NGO — foundation (Phase 6, step 6.1). A separate app from the Institutions
// product: child-safeguarding focused, and with NO AI and NO emotion detection.
// Screens are built out in later steps; this is the shell that proves the app runs.
function App() {
  const [apiStatus, setApiStatus] = useState('checking');

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => setApiStatus(d.status === 'ok' ? 'ok' : 'down'))
      .catch(() => setApiStatus('down'));
  }, []);

  return (
    <Routes>
      <Route path="/" element={<Landing apiStatus={apiStatus} />} />
    </Routes>
  );
}

export default App;
