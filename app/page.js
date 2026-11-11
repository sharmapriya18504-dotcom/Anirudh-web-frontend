import React from 'react';
import PageView from '../src/views/HomePage.jsx';
import { metadataFor } from '../src/site/seo.js';

export async function generateMetadata() {
  return metadataFor({
    title: "Anirudh Kumar | SEO Expert & Digital Marketer",
    description: "Anirudh Kumar is a freelance SEO expert and digital marketer. Remote across India, on-site in Lucknow, Kanpur and Noida. Get a free SEO audit.",
    path: "/",
  });
}

export default function Page() {
  return <PageView />;
}
