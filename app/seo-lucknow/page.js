import React from 'react';
import PageView from '../../src/views/SeoLucknowPage.jsx';
import { metadataFor } from '../../src/site/seo.js';

export async function generateMetadata() {
  return metadataFor({
    title: "SEO Services in Lucknow | Anirudh Kumar",
    description: "SEO services in Lucknow for businesses that want Google rankings and local enquiries, handled directly by Anirudh Kumar.",
    path: "/seo-lucknow",
  });
}

export default function Page() {
  return <PageView />;
}
