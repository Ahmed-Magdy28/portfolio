'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { ContentLocale, SiteContent } from '../lib/content.server';
import type { Locale, TranslationKeys } from '../i18n/translations';

export interface RootData {
  siteContentByLocale: Record<ContentLocale, SiteContent>;
  translations: Record<Locale, TranslationKeys>;
  adminRoutePath: string;
  isAdminAuthenticated: boolean;
  siteUrl: string;
}

const RootDataContext = createContext<RootData | null>(null);

export const RootDataProvider = ({
  data,
  children,
}: {
  data: RootData;
  children: ReactNode;
}) => {
  const [adminState, setAdminState] = useState({
    isAdminAuthenticated: data.isAdminAuthenticated,
    adminRoutePath: data.adminRoutePath,
  });

  // Only verify admin session on the client when the non-sensitive hint cookie is present,
  // keeping all public pages statically rendered with zero extra API calls for normal visitors.
  useEffect(() => {
    if (!document.cookie.includes('__portfolio_admin_hint=1')) {
      return;
    }

    let cancelled = false;
    fetch('/api/__admin/auth', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then((result) => {
        if (!cancelled && result?.authenticated) {
          setAdminState({
            isAdminAuthenticated: true,
            adminRoutePath: result.adminRoutePath ?? '',
          });
        }
      })
      .catch(() => {
        // Ignore transient network errors
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <RootDataContext.Provider
      value={{
        ...data,
        isAdminAuthenticated: adminState.isAdminAuthenticated,
        adminRoutePath: adminState.adminRoutePath,
      }}
    >
      {children}
    </RootDataContext.Provider>
  );
};

export const useRootDataContext = () => {
  const context = useContext(RootDataContext);
  if (!context) {
    throw new Error('useRootDataContext must be used within a RootDataProvider');
  }
  return context;
};
