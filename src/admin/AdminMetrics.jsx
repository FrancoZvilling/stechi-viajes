import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { collection, query, where, documentId, getDocs } from 'firebase/firestore';
import {
    Users,
    Eye,
    MessageCircle,
    FileDown,
    RefreshCw,
    Download,
    Smartphone,
    Monitor,
    TrendingUp,
    TrendingDown,
    Minus,
    BarChart3,
    AlertCircle,
    Search,
    Instagram,
    MousePointerClick,
    Compass,
    MapPin
} from 'lucide-react';
import { db } from '../firebase';
import { useTrips } from '../hooks/useTrips';
import { getDateKeysRange } from '../utils/analytics';

const PERIODS = [
    { id: 'day', label: 'Hoy', days: 1, compareLabel: 'vs. ayer' },
    { id: 'week', label: 'Últimos 7 días', days: 7, compareLabel: 'vs. 7 días anteriores' },
    { id: 'month', label: 'Últimos 30 días', days: 30, compareLabel: 'vs. 30 días anteriores' }
];

const PAGE_LABELS = {
    home: 'Inicio',
    destinos: 'Buscador / Destinos',
    paquete: 'Detalle de Paquete',
    nosotros: 'Nosotros',
    faq: 'Preguntas Frecuentes',
    terminos: 'Términos y Condiciones',
    privacidad: 'Políticas de Privacidad',
    otra: 'Otras páginas'
};

const SERIES_OPTIONS = [
    { id: 'uniqueVisitors', label: 'Visitantes', color: '#164194' },
    { id: 'pageViews', label: 'Páginas Vistas', color: '#119CEA' },
    { id: 'conversions', label: 'Consultas / Reservas', color: '#16A34A' }
];

const formatShortDate = (dateKey) => {
    const [, month, day] = dateKey.split('-');
    return `${day}/${month}`;
};

const getDayConversions = (docData) => {
    if (!docData) return 0;
    return (
        (docData.waReserveClicks || 0) +
        (docData.waConsultClicks || 0) +
        (docData.waContactClicks || 0) +
        (docData.modalReserveSubmits || 0)
    );
};

const sumDocs = (dateKeys, docsByDate) => {
    const totals = {
        uniqueVisitors: 0,
        pageViews: 0,
        deviceMobile: 0,
        deviceDesktop: 0,
        waReserveClicks: 0,
        waConsultClicks: 0,
        waContactClicks: 0,
        modalReserveSubmits: 0,
        pdfDownloads: 0,
        heroSearches: 0,
        instagramClicks: 0,
        conversions: 0,
        pages: {},
        tripViews: {},
        tripReserves: {},
        tripPdfDownloads: {},
        categoryClicks: {}
    };

    const mergeMap = (target, source) => {
        if (!source || typeof source !== 'object') return;
        for (const [k, v] of Object.entries(source)) {
            if (typeof v === 'number' && Number.isFinite(v)) {
                target[k] = (target[k] || 0) + v;
            }
        }
    };

    for (const key of dateKeys) {
        const d = docsByDate[key];
        if (!d) continue;
        totals.uniqueVisitors += d.uniqueVisitors || 0;
        totals.pageViews += d.pageViews || 0;
        totals.deviceMobile += d.deviceMobile || 0;
        totals.deviceDesktop += d.deviceDesktop || 0;
        totals.waReserveClicks += d.waReserveClicks || 0;
        totals.waConsultClicks += d.waConsultClicks || 0;
        totals.waContactClicks += d.waContactClicks || 0;
        totals.modalReserveSubmits += d.modalReserveSubmits || 0;
        totals.pdfDownloads += d.pdfDownloads || 0;
        totals.heroSearches += d.heroSearches || 0;
        totals.instagramClicks += d.instagramClicks || 0;
        totals.conversions += getDayConversions(d);

        mergeMap(totals.pages, d.pages);
        mergeMap(totals.tripViews, d.tripViews);
        mergeMap(totals.tripReserves, d.tripReserves);
        mergeMap(totals.tripPdfDownloads, d.tripPdfDownloads);
        mergeMap(totals.categoryClicks, d.categoryClicks);
    }

    return totals;
};

const computeDelta = (current, previous) => {
    if (previous === 0) {
        if (current === 0) return { pct: 0, direction: 'flat' };
        return { pct: 100, direction: 'up', isNew: true };
    }
    const pct = Math.round(((current - previous) / previous) * 100);
    if (pct > 0) return { pct, direction: 'up' };
    if (pct < 0) return { pct, direction: 'down' };
    return { pct: 0, direction: 'flat' };
};

const formatCategoryLabel = (key) => {
    return key
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (char) => char.toUpperCase());
};

const DeltaBadge = ({ current, previous, compareLabel }) => {
    const delta = computeDelta(current, previous);
    if (delta.direction === 'flat') {
        return (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-gray-400">
                <Minus size={13} /> Sin cambios {compareLabel}
            </span>
        );
    }
    const isUp = delta.direction === 'up';
    return (
        <span className={`inline-flex items-center gap-1 text-xs font-bold ${isUp ? 'text-green-600' : 'text-red-500'}`}>
            {isUp ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
            {delta.isNew ? 'Nuevo' : `${isUp ? '+' : ''}${delta.pct}%`}
            <span className="font-normal text-gray-400">{compareLabel}</span>
        </span>
    );
};

const AdminMetrics = () => {
    const [periodId, setPeriodId] = useState('week');
    const [activeSeries, setActiveSeries] = useState('uniqueVisitors');
    const [hoveredBarIndex, setHoveredBarIndex] = useState(null);
    const [docsByDate, setDocsByDate] = useState({});
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);

    const { trips } = useTrips();

    const activePeriod = PERIODS.find((p) => p.id === periodId) || PERIODS[1];

    const currentDateKeys = useMemo(
        () => getDateKeysRange(activePeriod.days, 0),
        [activePeriod.days]
    );
    const previousDateKeys = useMemo(
        () => getDateKeysRange(activePeriod.days, activePeriod.days),
        [activePeriod.days]
    );

    const fetchMetrics = useCallback(async () => {
        setIsLoading(true);
        setError(null);
        try {
            const startKey = previousDateKeys[0];
            const endKey = currentDateKeys[currentDateKeys.length - 1];
            const q = query(
                collection(db, 'analytics_daily'),
                where(documentId(), '>=', startKey),
                where(documentId(), '<=', endKey)
            );
            const snapshot = await getDocs(q);
            const map = {};
            snapshot.forEach((docSnap) => {
                map[docSnap.id] = docSnap.data();
            });
            setDocsByDate(map);
        } catch (err) {
            console.error('Error cargando métricas:', err);
            setError(err);
        } finally {
            setIsLoading(false);
        }
    }, [currentDateKeys, previousDateKeys]);

    useEffect(() => {
        fetchMetrics();
    }, [fetchMetrics]);

    const currentTotals = useMemo(
        () => sumDocs(currentDateKeys, docsByDate),
        [currentDateKeys, docsByDate]
    );

    const previousTotals = useMemo(
        () => sumDocs(previousDateKeys, docsByDate),
        [previousDateKeys, docsByDate]
    );

    const dailySeries = useMemo(() => {
        return currentDateKeys.map((dateKey) => {
            const d = docsByDate[dateKey] || {};
            return {
                dateKey,
                label: formatShortDate(dateKey),
                uniqueVisitors: d.uniqueVisitors || 0,
                pageViews: d.pageViews || 0,
                conversions: getDayConversions(d),
                pdfDownloads: d.pdfDownloads || 0
            };
        });
    }, [currentDateKeys, docsByDate]);

    const tripsById = useMemo(() => {
        const map = {};
        trips.forEach((t) => {
            map[t.id] = t;
        });
        return map;
    }, [trips]);

    const topTrips = useMemo(() => {
        const allIds = new Set([
            ...Object.keys(currentTotals.tripViews),
            ...Object.keys(currentTotals.tripReserves),
            ...Object.keys(currentTotals.tripPdfDownloads)
        ]);
        return Array.from(allIds)
            .map((tripId) => {
                const trip = tripsById[tripId];
                const views = currentTotals.tripViews[tripId] || 0;
                const reserves = currentTotals.tripReserves[tripId] || 0;
                const pdfs = currentTotals.tripPdfDownloads[tripId] || 0;
                const rate = views > 0 ? Math.round((reserves / views) * 100) : 0;
                return {
                    id: tripId,
                    title: trip?.title || `Viaje (${tripId.slice(0, 6)}…)`,
                    country: trip?.country || 'Eliminado o archivado',
                    image: trip?.imageUrl || '',
                    views,
                    reserves,
                    pdfs,
                    rate
                };
            })
            .sort((a, b) => b.views - a.views || b.reserves - a.reserves)
            .slice(0, 10);
    }, [currentTotals, tripsById]);

    const topPages = useMemo(() => {
        return Object.entries(currentTotals.pages)
            .map(([key, count]) => ({
                key,
                label: PAGE_LABELS[key] || formatCategoryLabel(key),
                count
            }))
            .sort((a, b) => b.count - a.count);
    }, [currentTotals.pages]);

    const topCategories = useMemo(() => {
        return Object.entries(currentTotals.categoryClicks)
            .map(([key, count]) => ({
                key,
                label: formatCategoryLabel(key),
                count
            }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 6);
    }, [currentTotals.categoryClicks]);

    const interactionBreakdown = useMemo(() => {
        const items = [
            { label: 'Reservar Ahora (WhatsApp)', count: currentTotals.waReserveClicks, icon: MessageCircle, color: 'bg-green-500' },
            { label: 'Consultar Asesor (WhatsApp)', count: currentTotals.waConsultClicks, icon: MessageCircle, color: 'bg-emerald-500' },
            { label: 'WhatsApp Contacto / FAQ', count: currentTotals.waContactClicks, icon: MessageCircle, color: 'bg-teal-500' },
            { label: 'Envíos Modal "Reservar"', count: currentTotals.modalReserveSubmits, icon: MousePointerClick, color: 'bg-secondary' },
            { label: 'Descargas Itinerario PDF', count: currentTotals.pdfDownloads, icon: FileDown, color: 'bg-primary' },
            { label: 'Búsquedas en el Hero', count: currentTotals.heroSearches, icon: Search, color: 'bg-indigo-500' },
            { label: 'Clics en Instagram', count: currentTotals.instagramClicks, icon: Instagram, color: 'bg-pink-500' }
        ];
        const maxCount = Math.max(...items.map((i) => i.count), 1);
        return items.map((item) => ({
            ...item,
            widthPct: Math.round((item.count / maxCount) * 100)
        }));
    }, [currentTotals]);

    const conversionRate = currentTotals.uniqueVisitors > 0
        ? ((currentTotals.conversions / currentTotals.uniqueVisitors) * 100).toFixed(1)
        : '0.0';

    const pagesPerVisitor = currentTotals.uniqueVisitors > 0
        ? (currentTotals.pageViews / currentTotals.uniqueVisitors).toFixed(1)
        : '0.0';

    const totalDevices = currentTotals.deviceMobile + currentTotals.deviceDesktop;
    const mobilePct = totalDevices > 0 ? Math.round((currentTotals.deviceMobile / totalDevices) * 100) : 0;
    const desktopPct = totalDevices > 0 ? 100 - mobilePct : 0;

    const handleExportCSV = () => {
        const headers = [
            'Fecha',
            'Visitantes Unicos',
            'Paginas Vistas',
            'Movil',
            'Escritorio',
            'Reservar Ahora (WA)',
            'Consultar Asesor (WA)',
            'Contacto WA',
            'Modal Reserva',
            'Total Conversiones',
            'Descargas PDF',
            'Busquedas Hero',
            'Clics Instagram'
        ];
        const rows = currentDateKeys.map((dateKey) => {
            const d = docsByDate[dateKey] || {};
            return [
                dateKey,
                d.uniqueVisitors || 0,
                d.pageViews || 0,
                d.deviceMobile || 0,
                d.deviceDesktop || 0,
                d.waReserveClicks || 0,
                d.waConsultClicks || 0,
                d.waContactClicks || 0,
                d.modalReserveSubmits || 0,
                getDayConversions(d),
                d.pdfDownloads || 0,
                d.heroSearches || 0,
                d.instagramClicks || 0
            ].join(',');
        });
        const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `metricas_stechi_tours_${periodId}_${currentDateKeys[currentDateKeys.length - 1]}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    // Chart computations
    const selectedSeriesMeta = SERIES_OPTIONS.find((s) => s.id === activeSeries) || SERIES_OPTIONS[0];
    const maxSeriesValue = Math.max(...dailySeries.map((d) => d[activeSeries]), 1);
    const hasAnyActivity = currentTotals.pageViews > 0 || currentTotals.conversions > 0 || currentTotals.pdfDownloads > 0;

    return (
        <div className="space-y-8">
            {/* Controls Header */}
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
                <div className="flex flex-wrap items-center gap-2">
                    {PERIODS.map((p) => (
                        <button
                            key={p.id}
                            type="button"
                            onClick={() => setPeriodId(p.id)}
                            className={`px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                                periodId === p.id
                                    ? 'bg-primary text-white shadow-sm'
                                    : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
                            }`}
                        >
                            {p.label}
                        </button>
                    ))}
                </div>

                <div className="flex items-center gap-3 w-full lg:w-auto justify-end">
                    <button
                        type="button"
                        onClick={fetchMetrics}
                        disabled={isLoading}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gray-50 hover:bg-gray-100 text-primary font-bold text-sm transition-colors disabled:opacity-50 cursor-pointer"
                    >
                        <RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} />
                        Actualizar
                    </button>
                    <button
                        type="button"
                        onClick={handleExportCSV}
                        disabled={isLoading}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-secondary hover:bg-blue-600 text-white font-bold text-sm shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
                    >
                        <Download size={16} />
                        Exportar CSV
                    </button>
                </div>
            </div>

            {error ? (
                <div className="bg-red-50 border border-red-200 rounded-3xl p-10 text-center max-w-xl mx-auto">
                    <AlertCircle size={40} className="mx-auto text-red-500 mb-3" />
                    <h3 className="text-xl font-serif font-bold text-primary mb-2">No se pudieron cargar las métricas</h3>
                    <p className="text-gray-600 font-sans text-sm mb-6">Verifica tu conexión o permisos de administrador e intenta nuevamente.</p>
                    <button
                        type="button"
                        onClick={fetchMetrics}
                        className="bg-primary hover:bg-secondary text-white font-bold py-2.5 px-6 rounded-xl inline-flex items-center gap-2 cursor-pointer"
                    >
                        <RefreshCw size={16} /> Reintentar
                    </button>
                </div>
            ) : isLoading ? (
                <div className="py-20 flex flex-col items-center justify-center bg-white rounded-3xl border border-gray-100">
                    <div className="animate-spin rounded-full h-10 w-10 border-4 border-secondary border-t-transparent mb-3"></div>
                    <p className="text-gray-500 font-sans text-sm">Cargando métricas de uso...</p>
                </div>
            ) : (
                <>
                    {/* KPI Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
                        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
                            <div className="flex items-center justify-between mb-3">
                                <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Visitantes Únicos</span>
                                <div className="p-2 rounded-xl bg-blue-50 text-primary">
                                    <Users size={18} />
                                </div>
                            </div>
                            <p className="text-3xl font-sans font-extrabold text-primary mb-2">
                                {currentTotals.uniqueVisitors.toLocaleString('es-AR')}
                            </p>
                            <DeltaBadge
                                current={currentTotals.uniqueVisitors}
                                previous={previousTotals.uniqueVisitors}
                                compareLabel={activePeriod.compareLabel}
                            />
                        </div>

                        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
                            <div className="flex items-center justify-between mb-3">
                                <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Páginas Vistas</span>
                                <div className="p-2 rounded-xl bg-sky-50 text-secondary">
                                    <Eye size={18} />
                                </div>
                            </div>
                            <div className="flex items-baseline gap-2 mb-2">
                                <p className="text-3xl font-sans font-extrabold text-primary">
                                    {currentTotals.pageViews.toLocaleString('es-AR')}
                                </p>
                                <span className="text-xs font-semibold text-gray-400">
                                    ({pagesPerVisitor} pág./visita)
                                </span>
                            </div>
                            <DeltaBadge
                                current={currentTotals.pageViews}
                                previous={previousTotals.pageViews}
                                compareLabel={activePeriod.compareLabel}
                            />
                        </div>

                        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
                            <div className="flex items-center justify-between mb-3">
                                <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Consultas / Reservas</span>
                                <div className="p-2 rounded-xl bg-green-50 text-green-600">
                                    <MessageCircle size={18} />
                                </div>
                            </div>
                            <div className="flex items-baseline gap-2 mb-2">
                                <p className="text-3xl font-sans font-extrabold text-primary">
                                    {currentTotals.conversions.toLocaleString('es-AR')}
                                </p>
                                <span className="text-xs font-bold text-green-600 bg-green-50 px-2 py-0.5 rounded-full">
                                    {conversionRate}% conv.
                                </span>
                            </div>
                            <DeltaBadge
                                current={currentTotals.conversions}
                                previous={previousTotals.conversions}
                                compareLabel={activePeriod.compareLabel}
                            />
                        </div>

                        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
                            <div className="flex items-center justify-between mb-3">
                                <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Itinerarios PDF</span>
                                <div className="p-2 rounded-xl bg-purple-50 text-purple-600">
                                    <FileDown size={18} />
                                </div>
                            </div>
                            <p className="text-3xl font-sans font-extrabold text-primary mb-2">
                                {currentTotals.pdfDownloads.toLocaleString('es-AR')}
                            </p>
                            <DeltaBadge
                                current={currentTotals.pdfDownloads}
                                previous={previousTotals.pdfDownloads}
                                compareLabel={activePeriod.compareLabel}
                            />
                        </div>
                    </div>

                    {!hasAnyActivity && (
                        <div className="bg-blue-50/70 border border-blue-100 rounded-2xl p-6 flex items-start gap-4">
                            <BarChart3 size={24} className="text-secondary shrink-0 mt-0.5" />
                            <div>
                                <h4 className="font-serif font-bold text-primary mb-1">Aún no hay actividad registrada en este período</h4>
                                <p className="text-sm text-gray-600 font-sans">
                                    Las métricas son 100% anónimas y se actualizan automáticamente con cada visitante público. Tus propias visitas mientras estás logueada como administradora se excluyen para mantener los datos limpios.
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Daily Evolution Native SVG Chart */}
                    <div className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-gray-100">
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                            <div>
                                <h3 className="text-xl font-serif font-bold text-primary">Evolución Diaria</h3>
                                <p className="text-xs text-gray-400 font-sans mt-0.5">
                                    Zona horaria Argentina · Pasa el cursor sobre cada barra para ver el detalle
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {SERIES_OPTIONS.map((opt) => (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => setActiveSeries(opt.id)}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                                            activeSeries === opt.id
                                                ? 'bg-primary text-white shadow-sm'
                                                : 'bg-gray-50 text-gray-500 hover:bg-gray-100'
                                        }`}
                                    >
                                        <span
                                            className="w-2 h-2 rounded-full"
                                            style={{ backgroundColor: activeSeries === opt.id ? '#ffffff' : opt.color }}
                                        />
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="relative">
                            {hoveredBarIndex !== null && dailySeries[hoveredBarIndex] && (
                                <div className="mb-3 inline-flex flex-wrap items-center gap-4 bg-primary text-white text-xs font-sans px-4 py-2 rounded-xl shadow-md">
                                    <span className="font-bold">{dailySeries[hoveredBarIndex].dateKey}</span>
                                    <span>Visitantes: <strong>{dailySeries[hoveredBarIndex].uniqueVisitors}</strong></span>
                                    <span>Páginas: <strong>{dailySeries[hoveredBarIndex].pageViews}</strong></span>
                                    <span>Conversiones: <strong>{dailySeries[hoveredBarIndex].conversions}</strong></span>
                                    <span>PDFs: <strong>{dailySeries[hoveredBarIndex].pdfDownloads}</strong></span>
                                </div>
                            )}

                            <div className="w-full overflow-x-auto">
                                <svg
                                    viewBox="0 0 720 220"
                                    className="w-full h-56 min-w-[320px]"
                                    role="img"
                                    aria-label={`Gráfico de ${selectedSeriesMeta.label}`}
                                >
                                    {/* Horizontal Grid Lines */}
                                    {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                                        const y = 180 - ratio * 155;
                                        const tickVal = Math.round(maxSeriesValue * ratio);
                                        return (
                                            <g key={idx}>
                                                <line
                                                    x1="36"
                                                    y1={y}
                                                    x2="710"
                                                    y2={y}
                                                    stroke="#F1F5F9"
                                                    strokeWidth="1"
                                                />
                                                <text
                                                    x="30"
                                                    y={y + 4}
                                                    textAnchor="end"
                                                    fontSize="10"
                                                    fill="#94A3B8"
                                                >
                                                    {tickVal}
                                                </text>
                                            </g>
                                        );
                                    })}

                                    {/* Bars */}
                                    {dailySeries.map((point, idx) => {
                                        const chartWidth = 664;
                                        const slotWidth = chartWidth / dailySeries.length;
                                        const barWidth = Math.max(8, Math.min(44, slotWidth * 0.62));
                                        const x = 42 + idx * slotWidth + (slotWidth - barWidth) / 2;
                                        const val = point[activeSeries];
                                        const barHeight = val > 0 ? Math.max(4, (val / maxSeriesValue) * 155) : 2;
                                        const y = 180 - barHeight;
                                        const isHovered = hoveredBarIndex === idx;
                                        const showLabel =
                                            dailySeries.length <= 10 ||
                                            idx === 0 ||
                                            idx === dailySeries.length - 1 ||
                                            idx % Math.ceil(dailySeries.length / 8) === 0;

                                        return (
                                            <g
                                                key={point.dateKey}
                                                onMouseEnter={() => setHoveredBarIndex(idx)}
                                                onMouseLeave={() => setHoveredBarIndex(null)}
                                                className="cursor-pointer"
                                            >
                                                <rect
                                                    x={42 + idx * slotWidth}
                                                    y={20}
                                                    width={slotWidth}
                                                    height={175}
                                                    fill="transparent"
                                                />
                                                <rect
                                                    x={x}
                                                    y={y}
                                                    width={barWidth}
                                                    height={barHeight}
                                                    rx="4"
                                                    fill={val > 0 ? selectedSeriesMeta.color : '#E2E8F0'}
                                                    opacity={hoveredBarIndex === null || isHovered ? 1 : 0.45}
                                                />
                                                {showLabel && (
                                                    <text
                                                        x={x + barWidth / 2}
                                                        y={202}
                                                        textAnchor="middle"
                                                        fontSize="10"
                                                        fill={isHovered ? '#164194' : '#64748B'}
                                                        fontWeight={isHovered ? 'bold' : 'normal'}
                                                    >
                                                        {point.label}
                                                    </text>
                                                )}
                                            </g>
                                        );
                                    })}
                                </svg>
                            </div>
                        </div>
                    </div>

                    {/* Interactions + Devices & Pages */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                        {/* Key Clicks Breakdown */}
                        <div className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-gray-100">
                            <h3 className="text-xl font-serif font-bold text-primary mb-1">Clics y Movimientos Clave</h3>
                            <p className="text-xs text-gray-400 font-sans mb-6">Acciones realizadas por los visitantes dentro de la web</p>

                            <div className="space-y-4">
                                {interactionBreakdown.map((item) => {
                                    const Icon = item.icon;
                                    return (
                                        <div key={item.label}>
                                            <div className="flex justify-between items-center text-sm mb-1.5">
                                                <span className="font-sans font-semibold text-gray-700 flex items-center gap-2">
                                                    <Icon size={15} className="text-secondary" />
                                                    {item.label}
                                                </span>
                                                <span className="font-sans font-bold text-primary">
                                                    {item.count.toLocaleString('es-AR')}
                                                </span>
                                            </div>
                                            <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                                                <div
                                                    className={`${item.color} h-full rounded-full transition-all duration-500`}
                                                    style={{ width: `${item.count > 0 ? Math.max(4, item.widthPct) : 0}%` }}
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Right Column: Devices + Top Pages + Top Categories */}
                        <div className="space-y-6">
                            {/* Devices */}
                            <div className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-gray-100">
                                <h3 className="text-xl font-serif font-bold text-primary mb-4">Dispositivos</h3>
                                {totalDevices === 0 ? (
                                    <p className="text-sm text-gray-400 font-sans">Sin datos de dispositivos en este período.</p>
                                ) : (
                                    <>
                                        <div className="w-full h-4 rounded-full overflow-hidden flex bg-gray-100 mb-4">
                                            <div
                                                className="bg-secondary h-full transition-all"
                                                style={{ width: `${mobilePct}%` }}
                                                title={`Móvil: ${mobilePct}%`}
                                            />
                                            <div
                                                className="bg-primary h-full transition-all"
                                                style={{ width: `${desktopPct}%` }}
                                                title={`Escritorio: ${desktopPct}%`}
                                            />
                                        </div>
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="bg-gray-50 rounded-2xl p-4 flex items-center gap-3">
                                                <div className="p-2.5 rounded-xl bg-sky-100 text-secondary">
                                                    <Smartphone size={20} />
                                                </div>
                                                <div>
                                                    <p className="text-xs text-gray-500 font-bold uppercase">Móvil</p>
                                                    <p className="text-lg font-extrabold text-primary">
                                                        {mobilePct}% <span className="text-xs font-normal text-gray-400">({currentTotals.deviceMobile})</span>
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="bg-gray-50 rounded-2xl p-4 flex items-center gap-3">
                                                <div className="p-2.5 rounded-xl bg-blue-100 text-primary">
                                                    <Monitor size={20} />
                                                </div>
                                                <div>
                                                    <p className="text-xs text-gray-500 font-bold uppercase">Escritorio</p>
                                                    <p className="text-lg font-extrabold text-primary">
                                                        {desktopPct}% <span className="text-xs font-normal text-gray-400">({currentTotals.deviceDesktop})</span>
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    </>
                                )}
                            </div>

                            {/* Top Pages & Categories */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
                                    <h4 className="font-serif font-bold text-primary mb-4 flex items-center gap-2">
                                        <Compass size={18} className="text-secondary" /> Secciones Más Vistas
                                    </h4>
                                    {topPages.length === 0 ? (
                                        <p className="text-xs text-gray-400 font-sans">Sin vistas registradas.</p>
                                    ) : (
                                        <ul className="space-y-2.5">
                                            {topPages.map((page) => (
                                                <li key={page.key} className="flex justify-between items-center text-sm font-sans">
                                                    <span className="text-gray-600 truncate pr-2">{page.label}</span>
                                                    <span className="font-bold text-primary bg-gray-50 px-2.5 py-0.5 rounded-lg">{page.count}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>

                                <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
                                    <h4 className="font-serif font-bold text-primary mb-4 flex items-center gap-2">
                                        <MapPin size={18} className="text-secondary" /> Categorías Exploradas
                                    </h4>
                                    {topCategories.length === 0 ? (
                                        <p className="text-xs text-gray-400 font-sans">Sin clics en categorías aún.</p>
                                    ) : (
                                        <ul className="space-y-2.5">
                                            {topCategories.map((cat) => (
                                                <li key={cat.key} className="flex justify-between items-center text-sm font-sans">
                                                    <span className="text-gray-600 truncate pr-2">{cat.label}</span>
                                                    <span className="font-bold text-secondary bg-blue-50 px-2.5 py-0.5 rounded-lg">{cat.count}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Top Packages Table */}
                    <div className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-gray-100">
                        <div className="mb-6">
                            <h3 className="text-xl font-serif font-bold text-primary">Top Paquetes Más Visitados y Reservados</h3>
                            <p className="text-xs text-gray-400 font-sans mt-0.5">
                                Rendimiento individual de cada destino en el período seleccionado
                            </p>
                        </div>

                        {topTrips.length === 0 ? (
                            <p className="text-sm text-gray-400 font-sans py-6 text-center">
                                Todavía no hay visitas individuales a paquetes registradas en este período.
                            </p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse font-sans">
                                    <thead>
                                        <tr className="border-b border-gray-100 text-[0.7rem] uppercase tracking-wider text-gray-400">
                                            <th className="py-3 pr-4">Paquete</th>
                                            <th className="py-3 px-4 text-right">Vistas</th>
                                            <th className="py-3 px-4 text-right">PDFs</th>
                                            <th className="py-3 px-4 text-right">Reservar Ahora</th>
                                            <th className="py-3 pl-4 text-right">Conv.</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-50 text-sm">
                                        {topTrips.map((item) => (
                                            <tr key={item.id} className="hover:bg-gray-50/70 transition-colors">
                                                <td className="py-3.5 pr-4">
                                                    <div className="flex items-center gap-3">
                                                        {item.image ? (
                                                            <img
                                                                src={item.image}
                                                                alt={item.title}
                                                                className="w-11 h-11 rounded-xl object-cover shrink-0 border border-gray-100"
                                                            />
                                                        ) : (
                                                            <div className="w-11 h-11 rounded-xl bg-gray-100 flex items-center justify-center text-gray-400 shrink-0">
                                                                <MapPin size={18} />
                                                            </div>
                                                        )}
                                                        <div className="min-w-0">
                                                            <p className="font-bold text-primary truncate max-w-[240px] sm:max-w-xs">{item.title}</p>
                                                            <p className="text-xs text-gray-400">{item.country}</p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="py-3.5 px-4 text-right font-bold text-gray-700">{item.views}</td>
                                                <td className="py-3.5 px-4 text-right font-semibold text-purple-600">{item.pdfs}</td>
                                                <td className="py-3.5 px-4 text-right font-bold text-green-600">{item.reserves}</td>
                                                <td className="py-3.5 pl-4 text-right">
                                                    <span className="inline-block bg-blue-50 text-primary font-bold text-xs px-2.5 py-1 rounded-full">
                                                        {item.rate}%
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </>
            )}
        </div>
    );
};

export default AdminMetrics;
