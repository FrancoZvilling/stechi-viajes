const DEFAULT_ADMIN_EMAILS = ['paustechina@gmail.com'];

const parseAdminEmails = () => {
    const raw = import.meta.env.VITE_ADMIN_EMAILS;
    if (!raw || typeof raw !== 'string') {
        return DEFAULT_ADMIN_EMAILS;
    }
    const parsed = raw
        .split(',')
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean);

    return parsed.length > 0 ? parsed : DEFAULT_ADMIN_EMAILS;
};

export const ADMIN_EMAILS = parseAdminEmails();

export const isAdminUser = (user) => {
    if (!user || !user.email) return false;
    return ADMIN_EMAILS.includes(user.email.trim().toLowerCase());
};
