'use client';

import { usePathname, useRouter } from 'next/navigation';
import { ReactNode, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { SupabaseProvider } from '@/components/SupabaseProvider';
import { ToastProvider } from '@/components/ToastProvider';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import Sidebar from '@/components/SideBar';
import Topbar from '@/components/TopBar';

// Exact public paths.
const PUBLIC_PATHS = new Set([
  '/', '/login', '/signup', '/forgot-password', '/reset-password',
  '/features', '/pricing', '/terms', '/privacy', '/refund', '/contact',
  '/rescue', '/sessions', '/students',
]);

// SEO landing pages live under /start/<slug> and must never wear the app shell.
const PUBLIC_PREFIXES = ['/start'];

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PATHS.has(pathname)) return true;
  return PUBLIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export default function RootLayoutInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  // null = still checking, true = signed in, false = signed out.
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const isAppPage = !isPublicPath(pathname);

  // One session read for the whole app. Screens no longer have to guess.
  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) setHasSession(Boolean(data.session));
    });
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      setHasSession(Boolean(session));
    });
    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  // Every authenticated surface is gated here, once, instead of per page.
  useEffect(() => {
    if (!isAppPage || hasSession !== false) return;
    const target = `${pathname}${typeof window !== 'undefined' ? window.location.search : ''}`;
    router.replace(`/login?redirect=${encodeURIComponent(target)}`);
  }, [isAppPage, hasSession, pathname, router]);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 1023px)');
    const handleViewportChange = () => {
      if (!mediaQuery.matches) {
        setIsMobileSidebarOpen(false);
      }
    };

    handleViewportChange();
    mediaQuery.addEventListener('change', handleViewportChange);
    return () => mediaQuery.removeEventListener('change', handleViewportChange);
  }, []);

  useEffect(() => {
    setIsMobileSidebarOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!isMobileSidebarOpen) return;

    const previousOverflow = document.body.style.overflow;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMobileSidebarOpen(false);
    };

    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isMobileSidebarOpen]);

  // Holding the app shell back until we know who this is prevents a signed-out
  // visitor from seeing a sidebar full of doors that do not open.
  if (isAppPage && hasSession !== true) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#1E1F22]" role="status" aria-live="polite">
        <Loader2
          size={22}
          className="animate-spin text-[#2DD4BF] motion-reduce:animate-none"
          aria-hidden="true"
        />
        <span className="sr-only">Checking your session…</span>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <SupabaseProvider>
        <ToastProvider>
          {isAppPage ? (
            // --- App Layout (with Sidebar AND Topbar) ---
            <>
              <Sidebar
                isCollapsed={isSidebarCollapsed}
                isMobileOpen={isMobileSidebarOpen}
                onToggleCollapsed={() => setIsSidebarCollapsed((collapsed) => !collapsed)}
                onCloseMobile={() => setIsMobileSidebarOpen(false)}
              />
              {/* `w-full` here plus a left margin made the document 240px wider
                  than the viewport, which is where the app-wide horizontal
                  scrollbar came from. An auto width already fills whatever the
                  fixed sidebar leaves. */}
              <div className={`min-w-0 transition-[margin-left] duration-200 ease-in-out ${isSidebarCollapsed ? 'lg:ml-[72px]' : 'lg:ml-60'}`}>
                <Topbar onOpenMenu={() => setIsMobileSidebarOpen(true)} />
                <main className="min-w-0">
                  {children}
                </main>
              </div>
            </>
          ) : (
            // --- Public Layout (No Sidebar) ---
            <main>
              {children}
            </main>
          )}
        </ToastProvider>
      </SupabaseProvider>
    </ErrorBoundary>
  );
}
