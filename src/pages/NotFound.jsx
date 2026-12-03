import React from 'react';
import { Link } from 'react-router-dom';
import { Compass, Home, MapPin } from 'lucide-react';

const NotFound = () => {
    return (
        <div className="min-h-[75vh] bg-gray-50 flex items-center justify-center px-6 py-20">
            <div className="bg-white rounded-3xl p-10 md:p-14 max-w-lg w-full text-center shadow-xl border border-gray-100">
                <div className="w-20 h-20 bg-blue-50 text-secondary rounded-full flex items-center justify-center mx-auto mb-6">
                    <Compass size={40} />
                </div>
                <span className="inline-block text-xs font-bold uppercase tracking-widest text-secondary bg-blue-50 px-3 py-1 rounded-full mb-4">
                    Error 404
                </span>
                <h1 className="text-3xl md:text-4xl font-serif font-bold text-primary mb-4">
                    Página no encontrada
                </h1>
                <p className="text-gray-500 font-sans mb-8 leading-relaxed">
                    Parece que este destino no figura en nuestro mapa. Vuelve al inicio o explora nuestros paquetes disponibles.
                </p>
                <div className="flex flex-col sm:flex-row gap-3 justify-center">
                    <Link
                        to="/"
                        className="bg-primary hover:bg-secondary text-white font-bold py-3 px-6 rounded-full flex items-center justify-center gap-2 transition-colors shadow-md"
                    >
                        <Home size={18} /> Volver al Inicio
                    </Link>
                    <Link
                        to="/destinos"
                        className="bg-blue-50 hover:bg-blue-100 text-primary font-bold py-3 px-6 rounded-full flex items-center justify-center gap-2 transition-colors"
                    >
                        <MapPin size={18} /> Ver Destinos
                    </Link>
                </div>
            </div>
        </div>
    );
};

export default NotFound;
