import { describe, expect, it } from 'vitest';
import { sanitizeUserHtml } from '../../../src/app/utils/sanitizeUserHtml';

describe('sanitizeUserHtml', () => {
  it.each([
    '<p>Hi <strong>a</strong> <em>b</em> <u>c</u> <s>d</s><br /></p>',
    '<h1>Title</h1><ol><li class="ql-indent-1">item</li></ol>',
    '<p class="ql-align-center"><span style="color:rgb(230, 0, 0)">x</span></p>',
    '<img src="data:image/png;base64,AAAA" />',
    '<a href="https://example.com" target="_blank" rel="noopener noreferrer">x</a>',
  ])('keeps editor output: %s', (html) => {
    expect(sanitizeUserHtml(html)).toBe(html);
  });

  it.each([
    '<script>alert(1)</script>',
    '<img src="x" onerror="alert(1)">',
    '<a href="javascript:alert(1)">x</a>',
    '<a href="java&#10;script:alert(1)">x</a>',
    '<a href="data:text/html,<script>alert(1)</script>">x</a>',
    '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
    '<svg><animate onbegin="alert(1)"></animate></svg>',
    '<p style="background:url(javascript:alert(1))">x</p>',
    '<textarea></textarea/><img src=x onerror=alert(1)></textarea>',
    '<noscript><p title="</noscript><img src=x onerror=alert(1)>">',
  ])('removes active content: %s', (html) => {
    expect(sanitizeUserHtml(html)).not.toMatch(
      /<(script|iframe|svg|animate|textarea|noscript)|<[^>]*(\son\w+=|javascript:|srcdoc|data:text)/i,
    );
  });
});
