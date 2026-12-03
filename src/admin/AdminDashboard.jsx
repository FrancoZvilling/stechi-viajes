import React, { useState, useEffect, lazy, Suspense } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { auth, db } from '../firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { deleteDoc, doc } from 'firebase/firestore';
import { LogOut, Plus, MapPin, Edit, Trash2, AlertCircle, RotateCcw, BarChart3, Briefcase, ExternalLink } from 'lucide-react';
import { motion } from 'framer-motion';
import { isAdminUser } from '../utils/adminAuth';
import { getDisplayPrice } from '../utils/tripFormatters';
import { deleteStorageFileSafe } from '../utils/storageHelpers';
import { useTrips } from '../hooks/useTrips';

const AdminMetrics = lazy(() => import('./AdminMetrics'));

const AdminDashboard = () => {
    const [user, setUser] = useState(() => auth.currentUser);
    const [searchParams, setSearchParams] = useSearchParams();
    const activeTab = searchParams.get('tab') === 'metricas' ? 'metricas' : 'viajes';

    const { trips, isLoading, error, retry } = useTrips();
    const navigate = useNavigate();

    const setActiveTab = (tab) => {
        if (tab === 'metricas') {
            setSearchParams({ tab: 'metricas' }, { replace: true });
        } else {
            setSearchParams({}, { replace: true });
        }
    };

    // Sync Auth state cleanly (ProtectedRoute ya bloquea accesos no autorizados)
    useEffect(() => {
        const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
            if (!currentUser || !isAdminUser(currentUser)) {
                navigate('/admin', { replace: true });
            } else {
                setUser(currentUser);
            }
        });
        return () => unsubscribeAuth();
    }, [navigate]);

    const handleLogout = async () => {
        try {
            await signOut(auth);
            navigate('/admin', { replace: true });
        } catch (err) {
            console.error("Error signing out: ", err);
        }
    };

    const handleDelete = async (tripId, imageUrl) => {
        if (window.confirm("¿Estás súper seguro de que deseas eliminar este viaje? Esta acción borrará todos sus datos y no se puede deshacer.")) {
            try {
                // Borrar documento de Firestore
                await deleteDoc(doc(db, 'trips', tripId));

                // Borrar imagen de Storage solo si pertenece a Firebase Storage (sin bloquear ni lanzar falsa alerta)
                await deleteStorageFileSafe(imageUrl);
            } catch (err) {
                console.error("Error al borrar el viaje:", err);
                alert("Hubo un error al intentar borrar el viaje. Revisa la consola.");
            }
        }
    };

    return (
        <div className="min-h-screen bg-gray-50 relative">
            {/* Topbar */}
            <div className="bg-primary text-white p-4 shadow-md sticky top-0 z-50">
                <div className="container mx-auto flex justify-between items-center gap-4">
                    <div className="flex items-center gap-4">
                        <span className="font-serif font-bold text-xl tracking-wider">
                            Stechi Tours <span className="text-secondary">Admin</span>
                        </span>
                    </div>
                    <div className="flex items-center gap-5">
                        <Link
                            to="/"
                            className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-white/80 hover:text-white transition-colors"
                        >
                            <ExternalLink size={15} /> Ver Web
                        </Link>
                        <span className="hidden md:block text-sm text-white/70">{user?.email}</span>
                        <button
                            type="button"
                            onClick={handleLogout}
                            className="flex items-center gap-2 hover:text-red-400 transition-colors text-sm font-bold cursor-pointer"
                        >
                            <LogOut size={18} /> Salir
                        </button>
                    </div>
                </div>
            </div>

            {/* Main Content */}
            <div className="container mx-auto px-4 py-8 md:py-10">
                {/* Tabs Navigation */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8 border-b border-gray-200 pb-4">
                    <div className="inline-flex bg-white p-1.5 rounded-2xl shadow-sm border border-gray-100 gap-1">
                        <button
                            type="button"
                            onClick={() => setActiveTab('viajes')}
                            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-sans font-bold text-sm transition-all cursor-pointer ${
                                activeTab === 'viajes'
                                    ? 'bg-primary text-white shadow-sm'
                                    : 'text-gray-500 hover:text-primary hover:bg-gray-50'
                            }`}
                        >
                            <Briefcase size={17} />
                            Viajes Cargados
                            <span
                                className={`text-xs px-2 py-0.5 rounded-full ${
                                    activeTab === 'viajes'
                                        ? 'bg-white/20 text-white'
                                        : 'bg-gray-100 text-gray-500'
                                }`}
                            >
                                {trips.length}
                            </span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('metricas')}
                            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-sans font-bold text-sm transition-all cursor-pointer ${
                                activeTab === 'metricas'
                                    ? 'bg-primary text-white shadow-sm'
                                    : 'text-gray-500 hover:text-primary hover:bg-gray-50'
                            }`}
                        >
                            <BarChart3 size={17} />
                            Métricas
                        </button>
                    </div>

                    {activeTab === 'viajes' && (
                        <Link
                            to="/admin/nuevo-viaje"
                            className="bg-secondary hover:bg-blue-600 text-white font-bold py-3 px-6 rounded-xl flex items-center gap-2 shadow-md hover:shadow-lg transition-all"
                        >
                            <Plus size={20} /> Agregar Viaje
                        </Link>
                    )}
                </div>

                {activeTab === 'metricas' ? (
                    <div>
                        <div className="mb-8">
                            <h1 className="text-3xl font-serif font-bold text-primary">Métricas de Uso</h1>
                            <p className="text-gray-500 font-sans mt-1">
                                Seguimiento anónimo de visitas, clics y rendimiento de tus paquetes.
                            </p>
                        </div>
                        <Suspense
                            fallback={
                                <div className="py-20 flex items-center justify-center">
                                    <div className="animate-spin rounded-full h-10 w-10 border-4 border-secondary border-t-transparent"></div>
                                </div>
                            }
                        >
                            <AdminMetrics />
                        </Suspense>
                    </div>
                ) : (
                    <>
                        <div className="mb-8">
                            <h1 className="text-3xl font-serif font-bold text-primary">Viajes Cargados</h1>
                            <p className="text-gray-500 font-sans mt-1">Gestiona los paquetes disponibles en tu web.</p>
                        </div>

                        {/* Trips List */}
                        {isLoading ? (
                            <div className="py-20 flex items-center justify-center">
                                <div className="animate-spin rounded-full h-12 w-12 border-4 border-secondary border-t-transparent"></div>
                            </div>
                        ) : error ? (
                            <div className="bg-red-50 border border-red-200 rounded-3xl p-10 text-center max-w-xl mx-auto">
                                <AlertCircle size={40} className="mx-auto text-red-500 mb-3" />
                                <h3 className="text-xl font-serif font-bold text-primary mb-2">No se pudieron cargar los viajes</h3>
                                <p className="text-gray-600 font-sans text-sm mb-6">Verifica tu conexión a internet o los permisos de Firebase e intenta nuevamente.</p>
                                <button
                                    type="button"
                                    onClick={retry}
                                    className="bg-primary hover:bg-secondary text-white font-bold py-2.5 px-6 rounded-xl inline-flex items-center gap-2 transition-colors cursor-pointer"
                                >
                                    <RotateCcw size={16} /> Reintentar
                                </button>
                            </div>
                        ) : trips.length === 0 ? (
                            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="bg-white rounded-3xl p-16 text-center shadow-sm border border-gray-100 flex flex-col items-center">
                                <div className="w-24 h-24 bg-gray-50 rounded-full flex flex-col items-center justify-center text-gray-300 mb-6">
                                    <MapPin size={40} />
                                </div>
                                <h3 className="text-2xl font-serif font-bold text-primary mb-2">Por el momento no hay viajes cargados</h3>
                                <p className="text-gray-500 font-sans max-w-md mx-auto mb-8">Comienza a nutrir tu web creando tu primer paquete de viaje. Podrás subir imágenes, precios y toda la info.</p>
                                <Link to="/admin/nuevo-viaje" className="bg-primary hover:bg-secondary text-white font-bold py-3 px-8 rounded-full shadow-lg transition-all">
                                    Crear mi primer viaje
                                </Link>
                            </motion.div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                                {trips.map(trip => (
                                    <div key={trip.id} className="bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-100 hover:shadow-md transition-shadow relative group">
                                        <div className="h-40 relative">
                                            <img src={trip.imageUrl || 'https://via.placeholder.com/400x300'} alt={trip.title} className="w-full h-full object-cover" />
                                            {trip.isFeatured && <span className="absolute top-2 left-2 bg-yellow-400 text-yellow-900 text-[0.65rem] font-bold px-2 py-1 rounded-md uppercase">Destacado</span>}
                                            {trip.isHero && <span className="absolute top-2 right-2 bg-purple-500 text-white text-[0.65rem] font-bold px-2 py-1 rounded-md uppercase">En Hero</span>}
                                        </div>
                                        <div className="p-4">
                                            <div className="flex gap-2 mb-2">
                                                <span className="text-xs font-bold text-secondary bg-blue-50 px-2 py-1 rounded-md">{trip.continent}</span>
                                                <span className="text-xs font-bold text-primary bg-gray-50 px-2 py-1 rounded-md">{trip.country}</span>
                                            </div>
                                            <h3 className="font-serif font-bold text-primary text-lg truncate mb-1">{trip.title}</h3>
                                            <p className="text-gray-500 font-sans text-sm font-bold mb-4">{getDisplayPrice(trip)}</p>
                                            
                                            <div className="flex gap-2 pt-4 border-t border-gray-100 mt-auto">
                                                <Link to={`/admin/editar-viaje/${trip.id}`} className="flex-1 bg-gray-50 hover:bg-gray-100 text-primary font-bold text-sm py-2 rounded-lg flex justify-center items-center gap-2 transition-colors">
                                                    <Edit size={16} /> Editar
                                                </Link>
                                                <button type="button" onClick={() => handleDelete(trip.id, trip.imageUrl)} className="flex-1 bg-red-50 hover:bg-red-500 text-red-600 hover:text-white font-bold text-sm py-2 rounded-lg flex justify-center items-center gap-2 transition-colors cursor-pointer">
                                                    <Trash2 size={16} /> Borrar
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
};

export default AdminDashboard;
