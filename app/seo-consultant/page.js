import React from 'react';
import PageView from '../../src/views/SeoConsultantPage.jsx';
import { metadataFor } from '../../src/site/seo.js';

export async function generateMetadata() {
  return metadataFor({
    title: "SEO Consultant | Anirudh Kumar",
    description: "One-to-one SEO consulting with Anirudh Kumar to review the site, the competition and the next steps.",
    path: "/seo-consultant",
  });
}

export default function Page() {
  return <PageView />;
}
