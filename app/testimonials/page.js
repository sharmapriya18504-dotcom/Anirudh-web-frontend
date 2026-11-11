import React from 'react';
import PageView from '../../src/views/TestimonialsPage.jsx';
import { metadataFor } from '../../src/site/seo.js';

export async function generateMetadata() {
  return metadataFor({
    title: "Client Testimonials | Anirudh Kumar",
    description: "Feedback from business owners who have worked with freelance SEO expert Anirudh Kumar.",
    path: "/testimonials",
  });
}

export default function Page() {
  return <PageView />;
}
