import React from 'react';
import { useAuth } from '../../shared/context/AuthContext';
import { SunIcon, MoonIcon, ShieldIcon } from '../../shared/icons/Icons';
import { ROUTES, navigateTo } from '../../utils/routes';
import SwasthyaLogo from '../branding/SwasthyaLogo';

export const AdminNavbar = ({ onNavigate }) => {
  const { user, logout, theme, toggleTheme } = useAuth();

  const handleSignOut = () => {
    logout();
    if (onNavigate) onNavigate(ROUTES.PUBLIC.HOME);
    else navigateTo(ROUTES.PUBLIC.HOME);
  };

  const handleLogoClick = () => {
    if (onNavigate) onNavigate(ROUTES.APP.ADMIN.DASHBOARD);
    else navigateTo(ROUTES.APP.ADMIN.DASHBOARD);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#0B0F17]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 shadow-xs font-sans transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        
        {/* Left: Branding & Role Badge */}
        <div className="flex items-center gap-3">
          <div 
            onClick={handleLogoClick}
            className="cursor-pointer flex items-center gap-2 hover:opacity-90 transition-opacity"
            title="Return to Master Registry"
          >
            <SwasthyaLogo variant={theme === 'dark' ? 'dark' : 'light'} height={32} />
          </div>

          <div className="hidden sm:flex items-center gap-2 pl-3 border-l border-slate-200 dark:border-slate-800">
            <span className="bg-[#FFE600] text-slate-950 font-black text-[10px] px-2.5 py-0.5 rounded-full uppercase tracking-wider shadow-2xs">
              👑 Super Admin
            </span>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
              Master Control Console
            </span>
          </div>
        </div>

        {/* Center: System Telemetry Indicators (Desktop) */}
        <div className="hidden md:flex items-center gap-2 bg-slate-100 dark:bg-slate-900/80 px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-400">
          <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            PostgreSQL 5432
          </span>
          <span className="text-slate-300 dark:text-slate-700">•</span>
          <span className="flex items-center gap-1.5 text-teal-600 dark:text-teal-400">
            SimpleJWT Auth
          </span>
          <span className="text-slate-300 dark:text-slate-700">•</span>
          <span className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400">
            ABDM Gateway
          </span>
        </div>

        {/* Right: Theme Toggle & Admin User Profile */}
        <div className="flex items-center gap-3">
          {/* Theme Toggle Button */}
          <button
            type="button"
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all cursor-pointer"
          >
            {theme === 'dark' ? <SunIcon size={16} /> : <MoonIcon size={16} />}
          </button>

          {/* Admin User Info Pill */}
          <div className="flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-800">
            <div className="w-8 h-8 rounded-xl bg-teal-700 text-white flex items-center justify-center font-black text-xs shadow-xs">
              A
            </div>
            <div className="hidden sm:block text-left">
              <div className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                {user?.first_name || user?.username || 'Administrator'}
              </div>
              <div className="text-[10px] text-teal-600 dark:text-teal-400 font-bold uppercase tracking-wider">
                Full Privileges
              </div>
            </div>
          </div>

          {/* 1-Click Red Sign Out Button */}
          <button
            type="button"
            onClick={handleSignOut}
            className="bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 text-xs font-bold px-3 py-1.5 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 active:scale-95 shadow-2xs"
            title="Sign Out of Admin Console"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>

      </div>
    </header>
  );
};

export default AdminNavbar;
