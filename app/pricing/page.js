import React from 'react';
import PageView from '../../src/views/PricingPage.jsx';
import { metadataFor } from '../../src/site/seo.js';

export async function generateMetadata() {
  return metadataFor({
    title: "SEO Pricing | Anirudh Kumar",
    description: "Clear monthly SEO and digital marketing pricing from Anirudh Kumar. Every engagement starts with a free SEO audit.",
    path: "/pricing",
  });
}

export default function Page() {
  return <PageView />;
}
