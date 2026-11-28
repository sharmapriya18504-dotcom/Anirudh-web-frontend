import React from 'react';
import Script from 'next/script';
import SiteShell from '../src/site/SiteShell.jsx';
import { SITE } from '../src/site/seo.js';
import { getPublicContent } from '../src/lib/publicContent.js';
import { jsonLd } from '../src/lib/sanitizeHtml.js';
import '../src/index.css';

const themeScript = `(function () {
  var version = 'ak_theme_pm_v1';
  try {
    if (!localStorage.getItem(version)) {
      localStorage.setItem(version, 'light');
      localStorage.setItem('theme', 'light');
      document.documentElement.setAttribute('data-theme', 'light');
    } else {
      var savedTheme = localStorage.getItem('theme') || 'light';
      document.documentElement.setAttribute('data-theme', savedTheme);
    }
    var path = location.pathname || '';
    if (path === '/admin' || path.indexOf('/admin/') === 0) {
      var adminTheme = localStorage.getItem('ak_admin_theme');
      if (adminTheme !== 'light' && adminTheme !== 'dark') adminTheme = 'dark';
      document.documentElement.setAttribute('data-admin-theme', adminTheme);
    }
  } catch (e) {}
})();`;

const schema = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Person',
      '@id': `${SITE}/#person`,
      name: 'Anirudh Kumar',
      url: SITE,
      jobTitle: 'SEO Expert & Digital Marketer',
      description: 'Freelance SEO expert and digital marketer helping businesses grow organic traffic and generate leads. Based in Lucknow, working pan-India.',
      telephone: '+91 86046 25862',
      email: 'anirudhkumarseo@gmail.com',
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Lucknow',
        addressRegion: 'Uttar Pradesh',
        addressCountry: 'IN',
      },
    },
    {
      '@type': 'ProfessionalService',
      '@id': `${SITE}/#business`,
      name: 'Anirudh Kumar – SEO Expert & Digital Marketer',
      url: SITE,
      telephone: '+91 86046 25862',
      email: 'anirudhkumarseo@gmail.com',
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Lucknow',
        addressRegion: 'Uttar Pradesh',
        addressCountry: 'IN',
      },
      areaServed: [
        { '@type': 'City', name: 'Lucknow' },
        { '@type': 'City', name: 'Kanpur' },
        { '@type': 'City', name: 'Noida' },
        { '@type': 'Country', name: 'India' },
      ],
      priceRange: '₹₹',
      sameAs: ['https://wa.me/918604625862'],
    },
  ],
};

export const metadata = {
  metadataBase: new URL(SITE),
  title: 'Anirudh Kumar | SEO Expert & Digital Marketer',
  description: 'Anirudh Kumar is a freelance SEO expert and digital marketer. Remote across India, on-site in Lucknow, Kanpur and Noida. Get a free SEO audit.',
  authors: [{ name: 'Anirudh Kumar' }],
  robots: { index: true, follow: true },
  alternates: { canonical: '/' },
  openGraph: {
    title: 'Anirudh Kumar | SEO Expert & Digital Marketer',
    description: 'Anirudh Kumar is a freelance SEO expert and digital marketer. Remote across India, on-site in Lucknow, Kanpur and Noida. Get a free SEO audit.',
    url: '/',
    type: 'website',
    locale: 'en_IN',
    siteName: 'Anirudh Kumar',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Anirudh Kumar | SEO Expert & Digital Marketer',
    description: 'Freelance SEO expert and digital marketer. Remote across India, on-site in Lucknow, Kanpur and Noida.',
  },
  icons: { icon: '/favicon.ico' },
};

export default async function RootLayout({ children }) {
  let initial = null;
  try {
    initial = await getPublicContent();
  } catch {
    initial = null;
  }
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Inter:wght@300;400;500;600;700;800&family=Outfit:wght@500;600;700;800;900&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Space+Grotesk:wght@500;600;700;800&display=swap" rel="stylesheet" />
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css" />
      </head>
      <body>
        <Script id="theme-init" strategy="beforeInteractive">{themeScript}</Script>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(schema) }} />
        <SiteShell initial={initial}>{children}</SiteShell>
      </body>
    </html>
  );
}
