"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function Sidebar() {
  const pathname = usePathname();

  // Define navigation structure matching Figma example
  const navLinks = [
    { name: 'Dashboard', href: '/dashboard', icon: '📊' },
    { name: 'Agent Terminal', href: '/sandbox', icon: '🤖' }, // Our current agent
    { name: 'Rule Vault', href: '/vault', icon: '🔐' },
    { name: 'Style Inspector', href: '/inspector', icon: '🔍' },
  ];

  return (
    // 🚨 THE FIX: Added w-[280px] shrink-0 to lock the width
    <aside className="w-[280px] shrink-0 bg-[var(--vira-sidebar-bg)] text-[var(--vira-sidebar-text)] border-r border-[var(--vira-sidebar-border)] flex flex-col h-screen font-sans">
      
      {/* Brand area with Logo from Figma */}
      <div className="p-6 border-b border-[var(--vira-sidebar-border)]">
        <h1 className="text-vira-body-sm font-black uppercase tracking-[0.2em] text-white">
          Vira.
        </h1>
        <span className="text-[10px] uppercase tracking-widest text-gray-500">
          Design System Authority
        </span>
      </div>

      {/* Main Navigation links */}
      <nav className="flex-grow p-4 space-y-2">
        {navLinks.map((link) => {
          const isActive = pathname === link.href;
          return (
            <Link 
              key={link.name} 
              href={link.href}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors ${
                isActive 
                  ? 'bg-[var(--vira-sidebar-active)] text-black' // Apply active green from tokens
                  : 'hover:bg-[var(--vira-sidebar-border)] text-gray-300'
              }`}
            >
              <span>{link.icon}</span>
              {link.name}
            </Link>
          );
        })}
      </nav>

      {/* User profile section matching Figma bottom nav */}
      <div className="p-4 border-t border-[var(--vira-sidebar-border)] mt-auto">
        <div className="bg-[var(--vira-sidebar-border)] p-3 rounded-xl flex items-center gap-3 text-sm">
          <div className="w-8 h-8 rounded-full bg-vira-bone text-black flex items-center justify-center font-bold">
            CH
          </div>
          <div className="flex flex-col">
            <span className="font-semibold text-white">Calvin Hayes</span>
            <span className="text-xs text-gray-500">Imac Vira-DS</span>
          </div>
        </div>
      </div>
    </aside>
  );
}