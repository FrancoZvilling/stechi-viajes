import { format, isValid } from 'date-fns';
import { es } from 'date-fns/locale';

export const WHATSAPP_NUMBER = '5493412517677';

export const parseSafeDate = (value) => {
    if (!value) return null;
    if (value instanceof Date) return isValid(value) ? value : null;
    if (typeof value?.toDate === 'function') {
        const d = value.toDate();
        return isValid(d) ? d : null;
    }
    const parsed = new Date(value);
    return isValid(parsed) ? parsed : null;
};

export const formatTripDates = (startIso, endIso, fallback = 'Fechas Flexibles') => {
    const start = parseSafeDate(startIso);
    const end = parseSafeDate(endIso);
    if (!start || !end) return fallback;
    return `${format(start, 'dd MMM', { locale: es })} - ${format(end, 'dd MMM', { locale: es })}`;
};

export const sanitizePdfFileName = (title) => {
    const raw = typeof title === 'string' ? title.trim() : '';
    const safe = raw
        .replace(/[/\\:*?"<>|]+/g, '')
        .replace(/\s+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 80);
    return safe ? `Itinerario_${safe}.pdf` : 'Itinerario_Stechi_Tours.pdf';
};

export const isConsultPrice = (trip) => {
    if (!trip) return true;
    if (trip.consultPrice === true) return true;
    const rawPrice = typeof trip.price === 'string' ? trip.price.trim() : '';
    if (!rawPrice) return true;
    return rawPrice.toLowerCase().includes('consultar');
};

export const getDisplayPrice = (trip) => {
    if (isConsultPrice(trip)) return 'Consultar Tarifa';
    return trip.price.trim();
};

export const hasDiscountOffer = (trip) => {
    if (isConsultPrice(trip)) return false;
    return typeof trip?.originalPrice === 'string' && trip.originalPrice.trim() !== '';
};

export const buildReserveWhatsAppUrl = (tripTitle) => {
    const cleanTitle = typeof tripTitle === 'string' && tripTitle.trim() ? tripTitle.trim() : 'este paquete';
    const message = `Hola, quiero reservar el viaje: ${cleanTitle}`;
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
};

export const buildConsultWhatsAppUrl = (tripTitle) => {
    const cleanTitle = typeof tripTitle === 'string' && tripTitle.trim() ? tripTitle.trim() : 'este paquete';
    const message = `Hola, me interesa recibir más información sobre el viaje: ${cleanTitle}`;
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
};
