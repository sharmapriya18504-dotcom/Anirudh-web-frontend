import fs from 'node:fs';
const file = process.argv[2];
const report = JSON.parse(fs.readFileSync(file, 'utf8'));
const categories = Object.fromEntries(Object.entries(report.categories).map(([key, value]) => [key, Math.round(value.score * 100)]));
const audits = ['largest-contentful-paint', 'cumulative-layout-shift', 'interaction-to-next-paint', 'total-blocking-time', 'max-potential-fid'];
const metrics = Object.fromEntries(audits.filter((id) => report.audits[id]).map((id) => [id, { display: report.audits[id].displayValue, score: report.audits[id].score, numericValue: report.audits[id].numericValue }]));
console.log(JSON.stringify({ lighthouseVersion: report.lighthouseVersion, requestedUrl: report.requestedUrl, formFactor: report.configSettings.formFactor, categories, metrics, warnings: report.runWarnings }, null, 2));
