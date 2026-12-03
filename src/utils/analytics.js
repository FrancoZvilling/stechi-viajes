import { doc, setDoc, increment } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { isAdminUser } from './adminAuth';

const ARGENTINA_TZ = 'America/Argentina/Buenos_Aires';
const VISIT_DAY_STORAGE_KEY = 'st_analytics_last_day';
const FLUSH_DELAY_MS = 2500;
const MAX_BATCH_INCREMENT = 20;

const BOT_UA_REGEX = /bot|crawler|spider|headless|lighthouse|pingdom|prerender|slurp|facebookexternalhit|^WhatsApp\//i;

const ALLOWED_TOP_COUNTERS = new Set([
    'uniqueVisitors',
    'pageViews',
    'deviceMobile',
    'deviceDesktop',
    'waReserveClicks',
    'waConsultClicks',
    'waContactClicks',
    'modalReserveSubmits',
    'pdfDownloads',
    'heroSearches',
    'instagramClicks'
]);

const ALLOWED_MAP_FIELDS = new Set([
    'pages',
    'tripViews',
    'tripReserves',
    'tripPdfDownloads',
    'categoryClicks'
]);

export const getArgentinaDateKey = (date = new Date()) => {
    try {
        return new Intl.DateTimeFormat('en-CA', {
            timeZone: ARGENTINA_TZ,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).format(date);
    } catch {
        return date.toISOString().slice(0, 10);
    }
};

export const getDateKeysRange = (days, offsetDays = 0) => {
    const keys = [];
    const now = new Date();
    for (let i = days - 1; i >= 0; i -= 1) {
        const d = new Date(now.getTime() - (i + offsetDays) * 24 * 60 * 60 * 1000);
        keys.push(getArgentinaDateKey(d));
    }
    return keys;
};

export const sanitizeAnalyticsKey = (raw, preserveCase = false) => {
    if (typeof raw !== 'string') return '';
    let normalized = raw.trim();
    if (!preserveCase) {
        normalized = normalized
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();
    }
    return normalized
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 60);
};

export const resolvePageKey = (pathname = '/') => {
    const clean = (pathname || '/').replace(/\/+$/, '') || '/';
    if (clean === '/') return 'home';
    if (clean === '/destinos') return 'destinos';
    if (clean.startsWith('/paquete/')) return 'paquete';
    if (clean === '/nosotros') return 'nosotros';
    if (clean === '/faq') return 'faq';
    if (clean === '/terminos') return 'terminos';
    if (clean === '/privacidad') return 'privacidad';
    return 'otra';
};

const isMobileDevice = () => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 768 || /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
};

const shouldSkipTracking = (pathname = '') => {
    if (typeof window === 'undefined') return true;
    const currentHash = window.location.hash || '';
    if (pathname.startsWith('/admin') || currentHash.startsWith('#/admin')) return true;
    if (isAdminUser(auth.currentUser)) return true;
    if (navigator.webdriver) return true;
    if (BOT_UA_REGEX.test(navigator.userAgent || '')) return true;
    return false;
};

// In-memory batch buffer & cooldown registry
let pendingDateKey = null;
let pendingCounters = {};
let pendingMaps = {};
let flushTimer = null;
const cooldownMap = new Map();

const isWithinCooldown = (cooldownKey, cooldownMs) => {
    const now = Date.now();
    const prev = cooldownMap.get(cooldownKey);
    if (prev && now - prev < cooldownMs) return true;
    cooldownMap.set(cooldownKey, now);
    // Keep cooldown registry bounded
    if (cooldownMap.size > 200) {
        const oldestKey = cooldownMap.keys().next().value;
        cooldownMap.delete(oldestKey);
    }
    return false;
};

const queueCounter = (field, amount = 1) => {
    if (!ALLOWED_TOP_COUNTERS.has(field)) return;
    pendingCounters[field] = Math.min((pendingCounters[field] || 0) + amount, MAX_BATCH_INCREMENT);
};

const queueMapCounter = (mapField, entryKey, amount = 1) => {
    if (!ALLOWED_MAP_FIELDS.has(mapField) || !entryKey) return;
    if (!pendingMaps[mapField]) pendingMaps[mapField] = {};
    pendingMaps[mapField][entryKey] = Math.min(
        (pendingMaps[mapField][entryKey] || 0) + amount,
        MAX_BATCH_INCREMENT
    );
};

export const flushAnalytics = async () => {
    if (flushTimer) {
        clearTimeout(flushTimer);
        flushTimer = null;
    }

    const hasCounters = Object.keys(pendingCounters).length > 0;
    const hasMaps = Object.keys(pendingMaps).length > 0;
    if (!hasCounters && !hasMaps) return;

    const dateKey = pendingDateKey || getArgentinaDateKey();
    const countersToSend = pendingCounters;
    const mapsToSend = pendingMaps;

    pendingDateKey = null;
    pendingCounters = {};
    pendingMaps = {};

    // Re-check admin session or admin route after async Firebase Auth restore
    if (isAdminUser(auth.currentUser)) return;
    if (typeof window !== 'undefined' && (window.location.hash || '').startsWith('#/admin')) return;

    const payload = { date: dateKey };
    for (const [field, count] of Object.entries(countersToSend)) {
        if (count > 0) {
            payload[field] = increment(count);
        }
    }
    for (const [mapField, entries] of Object.entries(mapsToSend)) {
        const nested = {};
        for (const [entryKey, count] of Object.entries(entries)) {
            if (count > 0) {
                nested[entryKey] = increment(count);
            }
        }
        if (Object.keys(nested).length > 0) {
            payload[mapField] = nested;
        }
    }

    try {
        await setDoc(doc(db, 'analytics_daily', dateKey), payload, { merge: true });
    } catch {
        // Silencioso: la analítica nunca debe interrumpir ni mostrar errores al usuario
    }
};

const scheduleFlush = (immediate = false) => {
    if (immediate) {
        flushAnalytics();
        return;
    }
    if (!flushTimer) {
        flushTimer = setTimeout(() => {
            flushAnalytics();
        }, FLUSH_DELAY_MS);
    }
};

const ensureDailyDateContext = () => {
    const today = getArgentinaDateKey();
    if (pendingDateKey && pendingDateKey !== today) {
        flushAnalytics();
    }
    pendingDateKey = today;
    return today;
};

export const trackPageView = (pathname) => {
    if (shouldSkipTracking(pathname)) return;
    const pageKey = resolvePageKey(pathname);
    if (isWithinCooldown(`pv:${pathname}`, 1500)) return;

    const today = ensureDailyDateContext();

    // Unique daily visitor & device split (100% anonymous, only local date string)
    try {
        const lastVisitDay = window.localStorage.getItem(VISIT_DAY_STORAGE_KEY);
        if (lastVisitDay !== today) {
            window.localStorage.setItem(VISIT_DAY_STORAGE_KEY, today);
            queueCounter('uniqueVisitors', 1);
            queueCounter(isMobileDevice() ? 'deviceMobile' : 'deviceDesktop', 1);
        }
    } catch {
        // Fallback when localStorage is unavailable (strict private browsing)
        if (!isWithinCooldown('fallback_unique', 30 * 60 * 1000)) {
            queueCounter('uniqueVisitors', 1);
            queueCounter(isMobileDevice() ? 'deviceMobile' : 'deviceDesktop', 1);
        }
    }

    queueCounter('pageViews', 1);
    queueMapCounter('pages', pageKey, 1);
    scheduleFlush(false);
};

export const trackTripView = (tripId) => {
    if (!tripId || shouldSkipTracking()) return;
    const safeId = sanitizeAnalyticsKey(String(tripId), true);
    if (!safeId) return;
    if (isWithinCooldown(`tripView:${safeId}`, 10000)) return;

    ensureDailyDateContext();
    queueMapCounter('tripViews', safeId, 1);
    scheduleFlush(false);
};

export const trackEvent = (eventName, options = {}) => {
    if (shouldSkipTracking()) return;
    const { tripId, categoryName, immediate = true } = options;

    if (eventName === 'categoryClick') {
        const safeCat = sanitizeAnalyticsKey(categoryName || '');
        if (!safeCat || isWithinCooldown(`cat:${safeCat}`, 2000)) return;
        ensureDailyDateContext();
        queueMapCounter('categoryClicks', safeCat, 1);
        scheduleFlush(false);
        return;
    }

    if (!ALLOWED_TOP_COUNTERS.has(eventName)) return;
    const cooldownKey = `ev:${eventName}:${tripId || ''}`;
    if (isWithinCooldown(cooldownKey, 2000)) return;

    ensureDailyDateContext();
    queueCounter(eventName, 1);

    if (tripId) {
        const safeId = sanitizeAnalyticsKey(String(tripId), true);
        if (safeId) {
            if (eventName === 'waReserveClicks') {
                queueMapCounter('tripReserves', safeId, 1);
            } else if (eventName === 'pdfDownloads') {
                queueMapCounter('tripPdfDownloads', safeId, 1);
            }
        }
    }

    scheduleFlush(immediate);
};

// Flush pending batched events when user hides/leaves tab
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
            flushAnalytics();
        }
    });
    window.addEventListener('pagehide', () => {
        flushAnalytics();
    });
}
