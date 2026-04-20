"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function Sidebar() {
  const pathname = usePathname();

  const navLinks = [
    { name: 'Dashboard', href: '/dashboard', icon: '📊' },
    { name: 'Agent Terminal', href: '/sandbox', icon: '🤖' }, 
    { name: 'Rule Vault', href: '/vault', icon: '🔐' },
    { name: 'Style Inspector', href: '/inspector', icon: '🔍' },
  ];

  return (
    <aside className="w-[280px] shrink-0 bg-[var(--vira-sidebar-bg)] text-[var(--vira-sidebar-text)] border-r border-[var(--vira-sidebar-border)] flex flex-col h-screen font-sans">
      
      {/* Brand area */}
      <div className="p-v-4 border-b border-[var(--vira-sidebar-border)]">
        <h1 className="text-vira-body-sm font-black uppercase tracking-[0.2em] text-black">
          Vira.
        </h1>
        <span className="text-[10px] uppercase tracking-widest text-vira-neutral-400">
          Design System Authority
        </span>
      </div>

      {/* Main Navigation */}
      <nav className="flex-grow p-v-3 space-y-v-0.5">
        {navLinks.map((link) => {
          const isActive = pathname === link.href;
          return (
            <Link 
              key={link.name} 
              href={link.href}
              className={`flex items-center gap-v-2 px-v-3 py-v-2 rounded-xl text-vira-body-sm font-bold transition-all ${
                isActive 
                  ? 'bg-[var(--vira-sidebar-active)] text-vira-primary-600 shadow-sm border border-vira-primary-100' 
                  : 'hover:bg-white text-vira-neutral-500 hover:text-black hover:shadow-sm'
              }`}
            >
              <span>{link.icon}</span>
              {link.name}
            </Link>
          );
        })}
      </nav>

      {/* User profile */}
      <div className="p-v-3 border-t border-[var(--vira-sidebar-border)] mt-auto">
        <div className="bg-white border border-[var(--vira-sidebar-border)] p-v-2 rounded-xl flex items-center gap-v-2 shadow-sm">
          <div className="w-8 h-8 rounded-full bg-vira-primary-50 text-vira-primary-600 flex items-center justify-center font-black text-xs">
            CH
          </div>
          <div className="flex flex-col">
            <span className="text-xs font-black text-black leading-none mb-1">Calvin Hayes</span>
            <span className="text-[10px] font-bold text-vira-neutral-400 leading-none">Imac Vira-DS</span>
          </div>
        </div>
      </div>
    </aside>
  );
}