import React from 'react';
import PageView from '../../src/views/SeoExpertNoidaPage.jsx';
import { metadataFor } from '../../src/site/seo.js';

export async function generateMetadata() {
  return metadataFor({
    title: "SEO Expert in Noida | Anirudh Kumar",
    description: "On-site and hybrid SEO expert in Noida and NCR. Anirudh Kumar works directly on search, Maps and ads.",
    path: "/seo-expert-noida",
  });
}

export default function Page() {
  return <PageView />;
}
