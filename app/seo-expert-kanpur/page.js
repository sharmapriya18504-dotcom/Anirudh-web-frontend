import React from 'react';
import PageView from '../../src/views/SeoExpertKanpurPage.jsx';
import { metadataFor } from '../../src/site/seo.js';

export async function generateMetadata() {
  return metadataFor({
    title: "SEO Expert in Kanpur | Anirudh Kumar",
    description: "On-site SEO expert in Kanpur for manufacturers and local businesses that want calls from Google.",
    path: "/seo-expert-kanpur",
  });
}

export default function Page() {
  return <PageView />;
}
