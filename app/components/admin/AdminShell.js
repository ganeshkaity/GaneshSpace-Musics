"use client";

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeft, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import BrandLogo from '../music/BrandLogo';

const ADMIN_TABS = [
  { href: '/admin', match: ['/admin', '/admin/dashboard'], label: 'Dashboard' },
  { href: '/admin/users', match: ['/admin/users'], label: 'Users' },
  { href: '/admin/todays-trend', match: ['/admin/todays-trend'], label: "Today's Trend" },
  { href: '/admin/concerns', match: ['/admin/concerns'], label: 'Concerns' },
  { href: '/admin/notifications', match: ['/admin/notifications'], label: 'Notifications' },
  { href: '/admin/settings', match: ['/admin/settings'], label: 'Setting' },
];

export default function AdminShell({ title, subtitle, actions = null, children }) {
  const pathname = usePathname() || '/admin';
  const router = useRouter();
  const { currentUser, userProfile, logout } = useAuth();

  const isActiveTab = (tab) =>
    tab.href === '/admin'
      ? pathname === '/admin' || pathname === '/admin/dashboard'
      : tab.match.some((prefix) => pathname.startsWith(prefix));

  return (
    <div className="min-h-screen bg-[#0b0b0b] text-neutral-100 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-[#0b0b0b] border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/admin" className="flex items-center gap-2 shrink-0">
              <BrandLogo size={26} />
              <span className="text-sm font-bold tracking-tight text-white">
                GaneshSpace <span className="text-[#1ed760]">Admin</span>
              </span>
            </Link>
            <span className="hidden sm:inline text-white/20">/</span>
            <span className="hidden sm:inline text-xs text-neutral-400 truncate">
              {userProfile?.email || currentUser?.email || ''}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0 text-xs">
            <Link
              href="/musics"
              className="inline-flex items-center gap-1.5 text-neutral-300 hover:text-white transition"
            >
              <ArrowLeft size={14} />
              <span>App</span>
            </Link>
            <button
              type="button"
              onClick={async () => {
                await logout?.();
                router.replace('/login');
              }}
              className="inline-flex items-center gap-1.5 text-neutral-400 hover:text-white transition cursor-pointer"
              title="Log out"
            >
              <LogOut size={14} />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>

        {/* Navigation Strip */}
        <nav
          aria-label="Admin Navigation"
          className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-6 overflow-x-auto no-scrollbar border-t border-white/5"
        >
          {ADMIN_TABS.map((tab) => {
            const active = isActiveTab(tab);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`py-3 text-xs sm:text-sm font-semibold whitespace-nowrap border-b-2 transition ${
                  active
                    ? 'border-[#1ed760] text-white'
                    : 'border-transparent text-neutral-400 hover:text-white'
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {(title || actions) && (
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 mb-6 border-b border-white/10">
            <div>
              {title && (
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                  {title}
                </h1>
              )}
              {subtitle && (
                <p className="text-xs sm:text-sm text-neutral-400 mt-1">{subtitle}</p>
              )}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
          </div>
        )}

        {children}
      </main>
    </div>
  );
}
