import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';

// Define user type based on payload
interface User {
    id: number;
    username?: string;
    profil_pegawai_id?: number;
    nip?: string;
    email?: string;
    no_hp?: string;
    nama_lengkap: string;
    tipe_user_id: number;
    tipe_user_nama: string;
    instansi_id?: number;
    instansi_nama?: string;
    instansi_singkatan?: string;
    jabatan_id?: number;
    jabatan_nama?: string;
    bidang_id?: number;
    bidang_nama?: string;
    bidang_singkatan?: string;
    sub_bidang_id?: number;
    sub_bidang_nama?: string;
    foto_profil?: string;
    signature_image?: string;
    paraf_image?: string;
    tema?: string;
    tema_custom_colors?: any;
    appSettings?: {
        theme_mode: 'per_user' | 'follow_admin';
        admin_theme: string;
        admin_custom_colors: any;
    };
}

const isPwaStandalone = (): boolean =>
    typeof window !== 'undefined' &&
    (Boolean(window.matchMedia?.('(display-mode: standalone)').matches) ||
        (window.navigator as any)?.standalone === true);

const shouldRestorePersistentAuth = (): boolean =>
    isPwaStandalone() || (typeof window !== 'undefined' && localStorage.getItem('auth_persistent') === 'true');

interface AuthContextType {
    user: User | null;
    token: string | null;
    isAuthenticated: boolean;
    login: (token: string, user: User, rememberMe?: boolean) => void;
    logout: () => void;
    updateUser: (newData: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType>({
    user: null,
    token: null,
    isAuthenticated: false,
    login: () => { },
    logout: () => { },
    updateUser: () => { },
});

export const useAuth = () => useContext(AuthContext);

interface AuthProviderProps {
    children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
    const [token, setToken] = useState<string | null>(() => {
        const sessionToken = sessionStorage.getItem('token');
        if (sessionToken) return sessionToken;
        if (shouldRestorePersistentAuth()) {
            const localToken = localStorage.getItem('token');
            if (localToken) {
                sessionStorage.setItem('token', localToken);
                return localToken;
            }
        }
        return null;
    });
    const [user, setUser] = useState<User | null>(() => {
        const sessionUser = sessionStorage.getItem('user');
        const storedUser = sessionUser || (shouldRestorePersistentAuth() ? localStorage.getItem('user') : null);
        if (storedUser) {
            if (!sessionUser) {
                sessionStorage.setItem('user', storedUser);
            }
            try {
                return JSON.parse(storedUser);
            } catch (e) {
                console.error('Failed to parse stored user', e);
                return null;
            }
        }
        return null;
    });

    const login = (newToken: string, newUser: User, rememberMe = false) => {
        const serializedUser = JSON.stringify(newUser);
        const persist = isPwaStandalone() || Boolean(rememberMe);
        if (persist) {
            localStorage.setItem('token', newToken);
            localStorage.setItem('user', serializedUser);
            localStorage.setItem('auth_persistent', 'true');
        } else {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            localStorage.removeItem('auth_persistent');
        }
        sessionStorage.setItem('token', newToken);
        sessionStorage.setItem('user', serializedUser);
        sessionStorage.setItem('fresh_login_session', 'true');
        sessionStorage.removeItem('skp_login_checked');
        setToken(newToken);
        setUser(newUser);
    };

    const logout = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        localStorage.removeItem('auth_persistent');
        sessionStorage.removeItem('token');
        sessionStorage.removeItem('user');
        sessionStorage.removeItem('app-theme');
        sessionStorage.removeItem('app-custom-colors');
        sessionStorage.removeItem('skp_login_checked');
        sessionStorage.removeItem('fresh_login_session');
        setToken(null);
        setUser(null);
    };

    const updateUser = (newData: Partial<User>) => {
        if (user) {
            const updatedUser = { ...user, ...newData };
            const serialized = JSON.stringify(updatedUser);
            setUser(updatedUser);
            if (shouldRestorePersistentAuth()) {
                localStorage.setItem('user', serialized);
            }
            sessionStorage.setItem('user', serialized);
        }
    };

    useEffect(() => {
        const syncUser = async () => {
            if (!token) return;
            try {
                const res = await fetch('/api/auth/me', {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const data = await res.json();
                if (data.success && data.data) {
                    const freshUser = data.data;
                    setUser((prev) => {
                        const updatedUser = { ...prev, ...freshUser };
                        const serialized = JSON.stringify(updatedUser);
                        if (shouldRestorePersistentAuth()) {
                            localStorage.setItem('user', serialized);
                        }
                        sessionStorage.setItem('user', serialized);
                        return updatedUser;
                    });
                } else if (res.status === 401) {
                    logout();
                }
            } catch (err) {
                console.error('Failed to sync user session', err);
            }
        };
        syncUser();
    }, [token]);

    const isAuthenticated = !!token;

    return (
        <AuthContext.Provider value={{ user, token, isAuthenticated, login, logout, updateUser }}>
            {children}
        </AuthContext.Provider>
    );
};
