import { ref, deleteObject } from 'firebase/storage';
import { storage } from '../firebase';

export const isFirebaseStorageUrl = (url) => {
    if (typeof url !== 'string' || !url.trim()) return false;
    return (
        url.startsWith('gs://') ||
        url.startsWith('https://firebasestorage.googleapis.com/')
    );
};

export const deleteStorageFileSafe = async (url) => {
    if (!isFirebaseStorageUrl(url)) return false;
    try {
        const fileRef = ref(storage, url);
        await deleteObject(fileRef);
        return true;
    } catch (error) {
        console.warn('No se pudo eliminar el archivo de Storage (puede que ya no exista):', error);
        return false;
    }
};
