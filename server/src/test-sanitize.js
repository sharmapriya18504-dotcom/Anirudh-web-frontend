import { sanitizeRichText } from '../../src/lib/sanitizeHtml.js';

const samples = {
  quoted: '<p onclick="alert(1)">ok</p>',
  unquoted: '<img src=x onerror=alert(1)>',
  mixed: '<p OnClIcK=alert(1)>ok</p>',
  javascript: '<a href="javascript:alert(1)">click</a>',
  encoded: '<a href="&#106;avascript:alert(1)">click</a>',
  data: '<img src="data:text/html,<script>alert(1)</script>">',
  svg: '<svg><script>alert(1)</script></svg><p>ok</p>',
  image: '<img src="https://cdn.example/a.jpg" alt="cover" onload=alert(1)>',
  formatting: '<h2>Title</h2><p>Hello <strong>world</strong></p><ul><li>One</li></ul><a href="https://anirudhkumar.in">site</a><img src="/portrait.png" alt="Anirudh">',
};

const report = {};
for (const [name, html] of Object.entries(samples)) {
  report[name] = sanitizeRichText(html);
}
console.log(JSON.stringify(report, null, 2));
