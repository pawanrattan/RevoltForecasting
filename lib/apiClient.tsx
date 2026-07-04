'use client';

import axios from 'axios';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

const apiClient = axios.create({
    baseURL: process.env.NEXT_PUBLIC_API_URL || '',
    timeout: 10000000,
});

apiClient.interceptors.request.use(
    (config) => {
        if (typeof window !== 'undefined') {
            const token = localStorage.getItem('token');
            if (token) {
                config.headers.Authorization = `Bearer ${token}`;
            }
        }
        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

export function AxiosInterceptor({ children }: { children: React.ReactNode }) {
    const router = useRouter();

    useEffect(() => {
        // Response interceptor to handle 401 Unauthorized responses
        const interceptor = apiClient.interceptors.response.use(
            (response) => {
                return response;
            },
            (error) => {
                if (error.response && error.response.status === 401) {
                    // Token might be expired or invalid
                    localStorage.removeItem('token');
                    localStorage.removeItem('user');
                    sessionStorage.removeItem('sessionId');

                    router.push('/login');
                }
                return Promise.reject(error);
            }
        );

        // Cleanup interceptor on unmount
        return () => {
            apiClient.interceptors.response.eject(interceptor);
        };
    }, [router]);

    return <>{children} </>;
}

export default apiClient;
