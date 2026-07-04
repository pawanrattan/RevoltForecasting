'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import apiClient from './apiClient';

export function useAuthGuard() {
    const router = useRouter();
    const pathname = usePathname();
    const [loading, setLoading] = useState(true);

    const publicRoutes = ['/login'];
    const currentPath = pathname?.replace(/\/$/, '') || '/';
    const isPublicRoute = publicRoutes.includes(currentPath);

    useEffect(() => {
        const checkAuth = async () => {
            const token = localStorage.getItem('token');

            if (isPublicRoute) {
                if (token) {
                    // If they have a token, validate it. If valid, send to home.
                    try {
                        const res = await apiClient.post('/api/auth/validateLogin', null, {
                            headers: { Authorization: `Bearer ${token}` },
                        });
                        if (res.status === 200) {
                            router.push('/overview');
                            return;
                        }
                    } catch (err) {
                        // Token invalid, stay on login page
                        localStorage.removeItem('token');
                    }
                }
                setLoading(false);
                return;
            }

            if (!token) {
                router.push('/login');
                return;
            }

            try {
                const res = await apiClient.post('/api/auth/validateLogin', null, {
                    headers: { Authorization: `Bearer ${token}` },
                });

                if (res.status === 200) {
                    // Track login if no session id exists (new session)
                    const sessionId = sessionStorage.getItem('sessionId');
                    if (!sessionId) {
                        sessionStorage.setItem('sessionId', crypto.randomUUID());
                        apiClient.post('/api/auth/trackLogin').catch(() => {});
                    }
                    setLoading(false);
                } else {
                    localStorage.removeItem('token');
                    router.push('/login');
                }
            } catch (err) {
                localStorage.removeItem('token');
                router.push('/login');
            }
        };

        checkAuth();
    }, [router, pathname, isPublicRoute]);

    return loading;
}