import fs from 'fs';
import path from 'path';

const root = path.resolve('C:/Users/Priya Sharma/ak-ref');
const pagesDir = path.join(root, 'src/pages');
const viewsDir = path.join(root, 'src/views');
if (fs.existsSync(pagesDir) && !fs.existsSync(viewsDir)) fs.renameSync(pagesDir, viewsDir);

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full, out);
    else if (/\.(js|jsx)$/.test(name)) out.push(full);
  }
  return out;
}

const routerFile = path.join(root, 'src/lib/router.jsx');
for (const file of walk(path.join(root, 'src'))) {
  if (file.endsWith(`${path.sep}App.jsx`) || file.endsWith(`${path.sep}main.jsx`)) continue;
  let text = fs.readFileSync(file, 'utf8');
  if (text.includes('react-router-dom')) {
    let rel = path.relative(path.dirname(file), routerFile).replaceAll('\\', '/');
    if (!rel.startsWith('.')) rel = `./${rel}`;
    text = text.replaceAll("from 'react-router-dom'", `from '${rel}'`);
    text = text.replaceAll('from "react-router-dom"', `from '${rel}'`);
  }
  text = text.replaceAll('import.meta.env.VITE_API_URL || \'\'', 'process.env.NEXT_PUBLIC_API_URL || \'\'');
  const needsClient = file.startsWith(viewsDir) || file.endsWith(`${path.sep}AdminApp.jsx`);
  if (needsClient && !text.startsWith("'use client'")) text = `'use client';\n\n${text}`;
  fs.writeFileSync(file, text);
}

const blog = path.join(viewsDir, 'BlogPostPage.jsx');
let blogText = fs.readFileSync(blog, 'utf8');
blogText = blogText.replace(
  'export default function BlogPostPage() {\n  const [searchParams] = useSearchParams();\n  const posts = usePublishedPosts(BLOGS);\n  const slug = searchParams.get(\'post\') || posts[0]?.slug;',
  'export default function BlogPostPage({ slug: slugFromServer = \'\' }) {\n  const [searchParams] = useSearchParams();\n  const posts = usePublishedPosts(BLOGS);\n  const slug = slugFromServer || searchParams.get(\'post\') || posts[0]?.slug;'
);
fs.writeFileSync(blog, blogText);

const contact = path.join(viewsDir, 'ContactPage.jsx');
let contactText = fs.readFileSync(contact, 'utf8');
contactText = contactText.replace(
  'export default function ContactPage() {\n  const [searchParams] = useSearchParams();\n  const preselectedPlan = searchParams.get(\'plan\') || \'\';',
  'export default function ContactPage({ plan = \'\' }) {\n  const [searchParams] = useSearchParams();\n  const preselectedPlan = plan || searchParams.get(\'plan\') || \'\';'
);
fs.writeFileSync(contact, contactText);

const routes = [
  ['', 'HomePage', 'Anirudh Kumar | SEO Expert & Digital Marketer', 'Anirudh Kumar is a freelance SEO expert and digital marketer. Remote across India, on-site in Lucknow, Kanpur and Noida. Get a free SEO audit.', false],
  ['about', 'AboutPage', 'About Anirudh Kumar | Freelance SEO Expert', 'Anirudh Kumar is a freelance SEO expert and digital marketer based in Lucknow. He plans the work and does it directly, on-site in Lucknow, Kanpur and Noida.', false],
  ['services', 'ServicesPage', 'SEO and Digital Marketing Services | Anirudh Kumar', 'SEO, local SEO, Google Ads, Meta ads, social media, websites and growth consulting from freelance SEO expert Anirudh Kumar.', false],
  ['case-studies', 'CaseStudiesPage', 'SEO Case Studies | Anirudh Kumar', 'Case studies from Anirudh Kumar for clinics, manufacturers and coaching institutes.', false],
  ['pricing', 'PricingPage', 'SEO Pricing | Anirudh Kumar', 'Clear monthly SEO and digital marketing pricing from Anirudh Kumar. Every engagement starts with a free SEO audit.', false],
  ['blog', 'BlogPage', 'SEO Blog and Local Guides | Anirudh Kumar', 'Practical SEO guides for Google Maps, clinics, coaching institutes, ads and local businesses in India.', false],
  ['thank-you', 'ThankYouPage', 'Thank You | Anirudh Kumar', 'Your message has been received. Anirudh Kumar will review it personally.', true],
  ['privacy-policy', 'PrivacyPolicyPage', 'Privacy Policy | Anirudh Kumar', 'How Anirudh Kumar handles information sent through this website and the contact form.', false],
  ['seo-expert-lucknow', 'SeoExpertLucknowPage', 'SEO Expert in Lucknow | Anirudh Kumar', 'On-site SEO expert in Lucknow. Anirudh Kumar helps local businesses get found on Google and Google Maps.', false],
  ['seo-expert-kanpur', 'SeoExpertKanpurPage', 'SEO Expert in Kanpur | Anirudh Kumar', 'On-site SEO expert in Kanpur for manufacturers and local businesses that want calls from Google.', false],
  ['seo-expert-noida', 'SeoExpertNoidaPage', 'SEO Expert in Noida | Anirudh Kumar', 'On-site and hybrid SEO expert in Noida and NCR. Anirudh Kumar works directly on search, Maps and ads.', false],
  ['remote-seo-services', 'RemoteSeoPage', 'Remote SEO Services across India | Anirudh Kumar', 'Remote SEO and digital marketing for businesses across India, with on-site work in Lucknow, Kanpur and Noida.', false],
  ['seo-lucknow', 'SeoLucknowPage', 'SEO Services in Lucknow | Anirudh Kumar', 'SEO services in Lucknow for businesses that want Google rankings and local enquiries, handled directly by Anirudh Kumar.', false],
  ['smm-lucknow', 'SmmLucknowPage', 'Social Media Marketing in Lucknow | Anirudh Kumar', 'Social media marketing in Lucknow for Instagram and LinkedIn, planned and published with Anirudh Kumar.', false],
  ['ads-lucknow', 'AdsLucknowPage', 'Google Ads and Meta Ads in Lucknow | Anirudh Kumar', 'Google Ads and Meta ads in Lucknow, set up for enquiries and sales.', false],
  ['web-dev-lucknow', 'WebDevLucknowPage', 'Website Development in Lucknow | Anirudh Kumar', 'Fast, mobile-first websites in Lucknow, built to turn visitors into enquiries.', false],
  ['marketing-kanpur', 'MarketingKanpurPage', 'Digital Marketing in Kanpur | Anirudh Kumar', 'Digital marketing for Kanpur businesses, covering search, Maps, ads and websites.', false],
  ['seo-consultant', 'SeoConsultantPage', 'SEO Consultant | Anirudh Kumar', 'One-to-one SEO consulting with Anirudh Kumar to review the site, the competition and the next steps.', false],
  ['why-choose-us', 'WhyChooseUsPage', 'Why Work with Anirudh Kumar', 'Work directly with Anirudh Kumar. No junior handover, month-to-month engagements, and reports tied to enquiries.', false],
  ['results', 'ResultsPage', 'SEO Results | Anirudh Kumar', 'How Anirudh Kumar approaches SEO results for clinics, manufacturers, coaching institutes and local businesses.', false],
  ['testimonials', 'TestimonialsPage', 'Client Testimonials | Anirudh Kumar', 'Feedback from business owners who have worked with freelance SEO expert Anirudh Kumar.', false],
];

for (const [route, component, title, description, noindex] of routes) {
  const dir = route ? path.join(root, 'app', route) : path.join(root, 'app');
  fs.mkdirSync(dir, { recursive: true });
  const importPath = route ? `../../src/views/${component}.jsx` : `../src/views/${component}.jsx`;
  const seoPath = route ? `../../src/site/seo.js` : `../src/site/seo.js`;
  const robots = noindex ? '\n  robots: { index: false, follow: false },' : '';
  const file = `import React from 'react';
import PageView from '${importPath}';
import { pageMeta } from '${seoPath}';

export const metadata = {
  ...pageMeta({
    title: ${JSON.stringify(title)},
    description: ${JSON.stringify(description)},
    path: ${JSON.stringify(route ? `/${route}` : '/')},
  }),${robots}
};

export default function Page() {
  return <PageView />;
}
`;
  fs.writeFileSync(path.join(dir, 'page.js'), file);
}

fs.mkdirSync(path.join(root, 'app/admin'), { recursive: true });
fs.writeFileSync(path.join(root, 'app/admin/page.js'), `import React from 'react';
import AdminApp from '../../src/admin/AdminApp.jsx';

export const metadata = {
  title: 'Admin',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <AdminApp />;
}
`);

console.log('prepared');
