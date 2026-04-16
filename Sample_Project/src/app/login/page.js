'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { login, getCurrentUser } from '@/lib/storage';

export default function LoginPage() {
  const shopName = process.env.NEXT_PUBLIC_SHOP_NAME || 'Your Business';
  const defaultUser = process.env.NEXT_PUBLIC_ADMIN_USERNAME || 'admin';
  
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const router = useRouter();

  useEffect(() => {
    // If already logged in, go to dashboard
    const user = getCurrentUser();
    if (user) {
      router.push('/');
    }
  }, [router]);

  const handleLogin = (e) => {
    e.preventDefault();
    setError('');

    if (!username.trim() || !password.trim()) {
      setError('Please enter both username and password');
      return;
    }

    const user = login(username.trim(), password.trim());
    if (user) {
      // Store event to update Sidebar
      window.dispatchEvent(new Event('auth-change'));
      router.push('/');
    } else {
      setError('Invalid username or password');
    }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'var(--bg-primary)',
      zIndex: 200,
    }}>
      <div className="card" style={{ width: '100%', maxWidth: '400px', padding: '32px' }}>
        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '16px' }}>
            <img
              src="/logo.jpg"
              alt={shopName}
              style={{ width: '72px', height: '72px', objectFit: 'contain', borderRadius: '16px' }}
              onError={(e) => { e.currentTarget.src = '/logo.svg'; }}
            />
          </div>
          <h1 style={{ fontSize: '24px', fontWeight: 800 }}>{shopName}</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginTop: '8px' }}>Sign in to continue to your dashboard</p>
        </div>

        <form onSubmit={handleLogin}>
          <div className="form-group">
            <label className="form-label">Username</label>
            <input
              type="text"
              className="form-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter username"
              autoFocus
            />
          </div>

          <div className="form-group">
            <label className="form-label">Password</label>
            <input
              type="password"
              className="form-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
            />
          </div>

          {error && <div style={{ color: 'var(--accent-red)', fontSize: '13px', marginBottom: '16px', textAlign: 'center' }}>{error}</div>}

          <button type="submit" className="btn btn-primary" style={{ width: '100%', padding: '12px' }}>
            Sign In
          </button>
        </form>

        <div style={{ marginTop: '24px', textAlign: 'center', fontSize: '12px', color: 'var(--text-muted)' }}>
          System default username: {defaultUser}
        </div>
      </div>
    </div>
  );
}
