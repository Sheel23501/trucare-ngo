import { useEffect, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Landing from './pages/Landing.jsx';
import KidHome from './pages/KidHome.jsx';
import CounsellorHome from './pages/CounsellorHome.jsx';
import AdminHome from './pages/AdminHome.jsx';
import Join from './pages/Join.jsx';
import SignIn from './pages/SignIn.jsx';
import { RequireRole } from './components/ui.jsx';

// TruCare NGO — a separate app from the Institutions product: child-safeguarding focused, and
// with NO AI and NO emotion detection. Screens read Firestore under the 6.4 rules (step 6.5).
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
      <Route path="/join" element={<Join />} />
      <Route path="/sign-in" element={<SignIn />} />
      <Route path="/kid" element={<RequireRole roles={['kid']}><KidHome /></RequireRole>} />
      <Route path="/counsellor" element={<RequireRole roles={['counsellor', 'safeguarding_lead']}><CounsellorHome /></RequireRole>} />
      <Route path="/admin" element={<RequireRole roles={['ngo_admin']}><AdminHome /></RequireRole>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
