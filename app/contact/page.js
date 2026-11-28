import React from 'react';
import ContactPage from '../../src/views/ContactPage.jsx';
import { metadataFor } from '../../src/site/seo.js';

export async function generateMetadata() {
  return metadataFor({
    title: 'Contact Anirudh Kumar | Free SEO Audit',
    description: 'Request a free SEO audit from Anirudh Kumar. Call +91 86046 25862, email anirudhkumarseo@gmail.com, or send a message on WhatsApp.',
    path: '/contact',
  });
}

export default async function Page({ searchParams }) {
  const query = await searchParams;
  return <ContactPage plan={typeof query?.plan === 'string' ? query.plan : ''} />;
}
