'use client';

import React, { useEffect, useState } from 'react';
import NextLink from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

export function Link({ to, href, ...props }) {
  const dest = href || (typeof to === 'string' ? to : '/');
  return <NextLink href={dest} {...props} />;
}

export function useLocation() {
  const pathname = usePathname() || '/';
  const [hash, setHash] = useState('');

  useEffect(() => {
    const sync = () => setHash(window.location.hash || '');
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, [pathname]);

  return { pathname, hash, search: '', key: pathname };
}

export function useNavigate() {
  const router = useRouter();
  return (to) => {
    if (typeof to === 'number') {
      if (to < 0) router.back();
      return;
    }
    router.push(typeof to === 'string' ? to : '/');
  };
}

export function useSearchParams() {
  const pathname = usePathname();
  const [params, setParams] = useState(() => (
    typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search)
  ));

  useEffect(() => {
    setParams(new URLSearchParams(window.location.search));
  }, [pathname]);

  return [params];
}

export function Navigate({ to, replace = false }) {
  const router = useRouter();
  useEffect(() => {
    if (replace) router.replace(to);
    else router.push(to);
  }, [replace, router, to]);
  return null;
}
