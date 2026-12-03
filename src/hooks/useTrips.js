import { useContext } from 'react';
import { TripsContext } from '../context/TripsContext';

export const useTrips = () => {
    const context = useContext(TripsContext);
    if (!context) {
        throw new Error('useTrips debe utilizarse dentro de un TripsProvider');
    }
    return context;
};
