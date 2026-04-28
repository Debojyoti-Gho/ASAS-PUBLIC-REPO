import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { onAuthStateChange, checkDeviceId } from './authService';

const ProtectedRoute = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChange(async (user) => {
      if (user) {
        const result = await checkDeviceId(user.uid);
        setAuthenticated(result.success);
      } else {
        setAuthenticated(false);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  return authenticated ? children : <Navigate to="/" replace />;
};

export default ProtectedRoute;
