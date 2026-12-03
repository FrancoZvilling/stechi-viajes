import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth } from '../firebase';
import { isAdminUser } from '../utils/adminAuth';

const ProtectedRoute = ({ children }) => {
    const [authState, setAuthState] = useState('loading');

    useEffect(() => {
        let isMounted = true;
        const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
            if (!isMounted) return;

            if (!currentUser) {
                setAuthState('unauthenticated');
                return;
            }

            if (!isAdminUser(currentUser)) {
                signOut(auth).catch((err) => console.error('Error al cerrar sesión no autorizada:', err));
                setAuthState('unauthorized');
                return;
            }

            setAuthState('authorized');
        });

        return () => {
            isMounted = false;
            unsubscribe();
        };
    }, []);

    if (authState === 'loading') {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50">
                <div className="animate-spin rounded-full h-12 w-12 border-4 border-secondary border-t-transparent"></div>
            </div>
        );
    }

    if (authState === 'unauthorized') {
        return <Navigate to="/admin" replace state={{ unauthorized: true }} />;
    }

    if (authState !== 'authorized') {
        return <Navigate to="/admin" replace />;
    }

    return children;
};

export default ProtectedRoute;
