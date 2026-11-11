import React from 'react';
import PageView from '../../src/views/AboutPage.jsx';
import { metadataFor } from '../../src/site/seo.js';

export async function generateMetadata() {
  return metadataFor({
    title: "About Anirudh Kumar | Freelance SEO Expert",
    description: "Anirudh Kumar is a freelance SEO expert and digital marketer based in Lucknow. He plans the work and does it directly, on-site in Lucknow, Kanpur and Noida.",
    path: "/about",
  });
}

export default function Page() {
  return <PageView />;
}
