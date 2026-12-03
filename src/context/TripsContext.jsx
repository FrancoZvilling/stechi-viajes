import React, { createContext, useState, useEffect, useCallback, useMemo } from 'react';
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore';
import { db } from '../firebase';

// eslint-disable-next-line react-refresh/only-export-components
export const TripsContext = createContext(null);

export const TripsProvider = ({ children }) => {
    const [trips, setTrips] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);
    const [retryToken, setRetryToken] = useState(0);

    const retry = useCallback(() => {
        setError(null);
        setIsLoading(true);
        setRetryToken((prev) => prev + 1);
    }, []);

    useEffect(() => {
        const q = query(collection(db, 'trips'), orderBy('createdAt', 'desc'));
        const unsubscribe = onSnapshot(
            q,
            (snapshot) => {
                try {
                    const mappedTrips = snapshot.docs.map((docSnap) => {
                        const data = docSnap.data();
                        return {
                            id: docSnap.id,
                            ...data,
                            image: data.imageUrl
                        };
                    });
                    setTrips(mappedTrips);
                    setError(null);
                    setIsLoading(false);
                } catch (err) {
                    console.error('Error procesando viajes:', err);
                    setError(err);
                    setIsLoading(false);
                }
            },
            (err) => {
                console.error('Error en suscripción de Firestore (trips):', err);
                setError(err);
                setIsLoading(false);
            }
        );

        return () => unsubscribe();
    }, [retryToken]);

    const value = useMemo(
        () => ({ trips, isLoading, error, retry }),
        [trips, isLoading, error, retry]
    );

    return <TripsContext.Provider value={value}>{children}</TripsContext.Provider>;
};
