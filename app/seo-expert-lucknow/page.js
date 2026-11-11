import React from 'react';
import PageView from '../../src/views/SeoExpertLucknowPage.jsx';
import { metadataFor } from '../../src/site/seo.js';

export async function generateMetadata() {
  return metadataFor({
    title: "SEO Expert in Lucknow | Anirudh Kumar",
    description: "On-site SEO expert in Lucknow. Anirudh Kumar helps local businesses get found on Google and Google Maps.",
    path: "/seo-expert-lucknow",
  });
}

export default function Page() {
  return <PageView />;
}
