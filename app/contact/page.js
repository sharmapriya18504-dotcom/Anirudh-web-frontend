import React from 'react';
import ContactPage from '../../src/views/ContactPage.jsx';
import { metadataFor } from '../../src/site/seo.js';

export const metadata = pageMeta({
  title: 'Contact Anirudh Kumar | Free SEO Audit',
  description: 'Request a free SEO audit from Anirudh Kumar. Call +91 86046 25862, email anirudhkumarseo@gmail.com, or send a message on WhatsApp.',
  path: '/contact',
});

export default function Page({ searchParams }) {
  return <ContactPage plan={typeof searchParams?.plan === 'string' ? searchParams.plan : ''} />;
}
