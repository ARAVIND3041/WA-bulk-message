'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';
import { getCurrentUser, logout } from '@/lib/storage';

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const shopName = process.env.NEXT_PUBLIC_SHOP_NAME || 'BulkSender';
  const [user, setUser] = useState(null);
  const [theme, setTheme] = useState('dark');

  useEffect(() => {
    const handleAuthChange = () => {
      setUser(getCurrentUser());
    };
    handleAuthChange();
    window.addEventListener('auth-change', handleAuthChange);
    return () => window.removeEventListener('auth-change', handleAuthChange);
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem('whatsapp_bulk_theme') || 'dark';
    setTheme(saved);
  }, []);

  if (pathname === '/login') {
    return null;
  }

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    localStorage.setItem('whatsapp_bulk_theme', next);
    document.documentElement.setAttribute('data-theme', next);
    window.dispatchEvent(new Event('theme-change'));
  }

  const handleLogout = () => {
    logout();
    setUser(null);
    window.dispatchEvent(new Event('auth-change'));
    router.push('/login');
  };

  const navItems = [
    { href: '/', icon: '📊', label: 'Dashboard' },
    { href: '/contacts', icon: '📁', label: 'Contacts' },
    { href: '/templates', icon: '🎨', label: 'Templates' },
    { href: '/send', icon: '📤', label: 'Send Messages' },
  ];

  if (user && user.role === 'admin') {
    navItems.push({ href: '/users', icon: '👥', label: 'Users' });
  }

  navItems.push({ href: '/blocklist', icon: '🚫', label: 'Blocklist' });
  navItems.push({ href: '/activity', icon: '📋', label: 'Activity Log' });

  return (
    <aside className="sidebar" style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <div className="sidebar-brand">
        <div className="sidebar-brand-icon" style={{ background: 'none', boxShadow: 'none', padding: 0, overflow: 'hidden', borderRadius: '10px' }}>
          <img
            src="/logo.jpg"
            alt={shopName}
            width={40}
            height={40}
            style={{ width: '40px', height: '40px', objectFit: 'contain', borderRadius: '10px' }}
            onError={(e) => { e.currentTarget.src = '/logo.svg'; }}
          />
        </div>
        <div className="sidebar-brand-text">
          <h2>{shopName}</h2>
          <span>WhatsApp Marketing</span>
        </div>
      </div>

      <nav className="sidebar-nav" style={{ flex: 1 }}>
        <div className="sidebar-nav-label">Main Menu</div>
        {navItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`sidebar-link ${pathname === item.href ? 'active' : ''}`}
          >
            <span className="sidebar-link-icon">{item.icon}</span>
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>

      <div className="sidebar-footer" style={{ borderTop: '1px solid var(--border-color)', padding: '16px' }}>
        {/* Theme toggle */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px', marginBottom: '8px' }}>
          <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            {theme === 'dark' ? '🌙 Dark Mode' : '☀️ Light Mode'}
          </span>
          <button
            className={`theme-toggle ${theme === 'light' ? 'on' : ''}`}
            onClick={toggleTheme}
            title="Toggle theme"
          />
        </div>

        {user ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-primary)', padding: '8px', background: 'var(--bg-card)', borderRadius: 'var(--radius-md)' }}>
              <span style={{ background: 'var(--accent-green-glow)', color: 'var(--accent-green)', width: '28px', height: '28px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>
                {user.username.charAt(0).toUpperCase()}
              </span>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: '13px', fontWeight: 'bold' }}>{user.username}</span>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'capitalize' }}>{user.role}</span>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="sidebar-link"
              style={{ width: '100%', background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left', color: 'var(--accent-red)' }}
            >
              <span className="sidebar-link-icon">🚪</span>
              <span>Logout</span>
            </button>
          </div>
        ) : (
          <div className="sidebar-link" style={{ cursor: 'pointer', color: 'var(--accent-green)' }} onClick={() => router.push('/login')}>
            <span className="sidebar-link-icon">🔐</span>
            <span>Login</span>
          </div>
        )}
      </div>
    </aside>
  );
}
