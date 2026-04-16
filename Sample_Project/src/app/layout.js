'use client';
import './globals.css';
import Sidebar from '@/components/Sidebar';
import { useEffect, useState } from 'react';

export default function RootLayout({ children }) {
  const [theme, setTheme] = useState('dark');

  useEffect(() => {
    const saved = localStorage.getItem('whatsapp_bulk_theme') || 'dark';
    setTheme(saved);
    document.documentElement.setAttribute('data-theme', saved);
  }, []);

  useEffect(() => {
    const onThemeChange = () => {
      const t = localStorage.getItem('whatsapp_bulk_theme') || 'dark';
      setTheme(t);
      document.documentElement.setAttribute('data-theme', t);
    };
    window.addEventListener('theme-change', onThemeChange);
    return () => window.removeEventListener('theme-change', onThemeChange);
  }, []);

  return (
    <html lang="en" data-theme={theme}>
      <body>
        <div className="app-layout">
          <Sidebar />
          <main className="main-content">
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
