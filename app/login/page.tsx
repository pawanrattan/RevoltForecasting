'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import apiClient from '@/lib/apiClient';
import './login.css';

export default function LoginPage() {
    const router = useRouter();
    const [formData, setFormData] = useState({
        username: '',
        password: '',
        department: 'Sales'
    });
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const departments = ['Sales', 'Service', 'Marketing', 'Management', 'IT', 'Finance'];

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
        if (error) setError('');
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        setError('');

        try {
            const response = await apiClient.post('/api/auth/login', formData);
            const { token } = response.data;

            if (token) {
                localStorage.setItem('token', token);
                router.push('/overview');
            } else {
                setError('Invalid response from server');
            }
        } catch (err: any) {
            console.error('Login error:', err);
            const msg = err.response?.data?.error || err.message || 'Login failed. Please try again.';
            setError(msg);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="login-page">
            <div className="login-card">
                <div className="logo-section">
                    <div className="logo-mark">
                        <img 
                            src="/revolt-motors-logo.png" 
                            alt="Revolt Motors" 
                            style={{ 
                                width: '100%', 
                                height: '100%', 
                                objectFit: 'contain', 
                                padding: '10px',
                                filter: 'brightness(0) invert(1)' 
                            }} 
                        />
                    </div>
                    <div className="logo-title">
                        <h1>Revolt Motors</h1>
                        <p>Enquiry Funnel Intelligence</p>
                    </div>
                </div>

                {error && (
                    <div className="error-message">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
                        </svg>
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label className="form-label" htmlFor="username">Username / ID</label>
                        <input
                            type="text"
                            id="username"
                            name="username"
                            className="form-input"
                            value={formData.username}
                            onChange={handleChange}
                            required
                            autoComplete="username"
                            placeholder="Enter your username"
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label" htmlFor="password">Security Password</label>
                        <input
                            type="password"
                            id="password"
                            name="password"
                            className="form-input"
                            value={formData.password}
                            onChange={handleChange}
                            required
                            autoComplete="current-password"
                            placeholder="••••••••"
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label" htmlFor="department">Department / Zone</label>
                        <select
                            id="department"
                            name="department"
                            className="form-select"
                            value={formData.department}
                            onChange={handleChange}
                            required
                        >
                            {departments.map(dept => (
                                <option key={dept} value={dept}>{dept}</option>
                            ))}
                        </select>
                    </div>

                    <button type="submit" className="submit-btn" disabled={isLoading}>
                        {isLoading ? 'Authenticating...' : 'Access Dashboard'}
                    </button>
                </form>

                <div className="login-footer">
                    &copy; {new Date().getFullYear()} Revolt Motors · ASM Terminal
                </div>
            </div>
        </div>
    );
}

