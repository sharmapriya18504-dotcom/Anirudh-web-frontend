'use client';

import React, { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Navbar from '../components/Navbar.jsx';
import Footer from '../components/Footer.jsx';
import Preloader from '../components/Preloader.jsx';
import BackToTop from '../components/BackToTop.jsx';
import FloatingWhatsApp from '../components/FloatingWhatsApp.jsx';
import ScrollProgressBar from '../components/ScrollProgressBar.jsx';
import MouseFollower from '../components/MouseFollower.jsx';
import { useSiteInteractions } from '../hooks/useSiteInteractions.js';
import { LoaderProvider, useLoader } from '../context/LoaderContext.jsx';
import { CmsNotice, CmsProvider } from '../cms/CmsContext.jsx';

function Shell({ children }) {
  const { refreshKey } = useLoader();
  const pathname = usePathname() || '/';
  const isBlogPost = pathname === '/blog-post';
  const isAdmin = pathname.startsWith('/admin');
  useSiteInteractions(refreshKey);

  useEffect(() => {
    document.body.classList.toggle('is-blog-post', isBlogPost);
    return () => document.body.classList.remove('is-blog-post');
  }, [isBlogPost]);

  if (isAdmin) return children;

  return (
    <div className="site-root">
      <Preloader />
      <ScrollProgressBar />
      <MouseFollower />
      <Navbar />
      <main className="main-content" key={refreshKey}><CmsNotice />{children}</main>
      {!isBlogPost && <Footer />}
      <FloatingWhatsApp />
      <BackToTop />
    </div>
  );
}

export default function SiteShell({ initial = null, children }) {
  return (
    <LoaderProvider>
      <CmsProvider initial={initial}>
        <Shell>{children}</Shell>
      </CmsProvider>
    </LoaderProvider>
  );
}
