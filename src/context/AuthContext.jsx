// Signed-in user + their server-set claims (role, ngoId, consented). Step 6.5.
// The claims come from the ID token; they are the only thing the app and the rules trust.
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut as fbSignOut } from 'firebase/auth';
import { auth } from '../config/firebase';

const AuthContext = createContext(null);

const readClaims = async (user, force = false) => {
  const { claims } = await user.getIdTokenResult(force);
  return { role: claims.role || null, ngoId: claims.ngoId || null, consented: claims.consented === true };
};

// eslint-disable-next-line react/prop-types
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [claims, setClaims] = useState({ role: null, ngoId: null, consented: false });
  const [loading, setLoading] = useState(true);

  useEffect(() => onAuthStateChanged(auth, async (u) => {
    setUser(u);
    setClaims(u ? await readClaims(u) : { role: null, ngoId: null, consented: false });
    setLoading(false);
  }), []);

  const refreshClaims = useCallback(async () => {
    if (auth.currentUser) setClaims(await readClaims(auth.currentUser, true));
  }, []);

  const signOut = useCallback(() => fbSignOut(auth), []);

  return (
    <AuthContext.Provider value={{ user, ...claims, loading, refreshClaims, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);

