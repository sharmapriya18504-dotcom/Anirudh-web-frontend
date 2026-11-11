import React from 'react';
import PageView from '../../src/views/ServicesPage.jsx';
import { metadataFor } from '../../src/site/seo.js';

export async function generateMetadata() {
  return metadataFor({
    title: "SEO and Digital Marketing Services | Anirudh Kumar",
    description: "SEO, local SEO, Google Ads, Meta ads, social media, websites and growth consulting from freelance SEO expert Anirudh Kumar.",
    path: "/services",
  });
}

export default function Page() {
  return <PageView />;
}
