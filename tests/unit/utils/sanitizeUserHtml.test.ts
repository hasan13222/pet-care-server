import { describe, expect, it } from 'vitest';
import {
  htmlToText,
  sanitizeUserHtml,
} from '../../../src/app/utils/sanitizeUserHtml';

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

  it.each([
    ['<p onclick="x" class="a ql-indent-1 b">x</p>', '<p class="ql-indent-1">x</p>'],
    ['<p style="color: red; position: fixed; color: url(x)">x</p>', '<p style="color:red">x</p>'],
    ['<a href="&#38;#106;avascript:alert(1)">x</a>', '<a>x</a>'],
    ['<a href=" JavaScript:alert(1)">x</a>', '<a>x</a>'],
    ['<a href="data:image/png;base64,AAAA">x</a>', '<a>x</a>'],
    ['<a href="https://a.test/?a=1&amp;b=2">x</a>', '<a href="https://a.test/?a=1&amp;b=2">x</a>'],
    ['<img src="https://a.test/&#34; onerror=&#34;alert(1)">', '<img src="https://a.test/&quot; onerror=&quot;alert(1)">'],
    ["<img src='https://a.test/x' alt='a\"b'>", '<img src="https://a.test/x" alt="a&quot;b">'],
    ['a<script>alert(1)</script>b<style>p{}</style>c', 'abc'],
    ['<!-- <b> -->x &lt;b&gt;', 'x &lt;b&gt;'],
    ['<div><p>x</p></div>', '<p>x</p>'],
  ])('cleans %s', (html, clean) => {
    expect(sanitizeUserHtml(html)).toBe(clean);
    expect(sanitizeUserHtml(clean)).toBe(clean);
  });

  // A post can be 100 KB, and it is sanitized each time it is read.
  it.each(['<p ', '<p x="', '<script>', '<b>', '<', '<!--', '</p>'])(
    'is fast for hostile input that starts with %s',
    (start) => {
      for (const part of ['a ', 'a= ', '" ', ' ', '=" ', start]) {
        const html = start + part.repeat(95_000 / part.length) + '>';
        const began = performance.now();
        sanitizeUserHtml(html);
        htmlToText(html);
        expect(performance.now() - began).toBeLessThan(1000);
      }
    },
  );

  // Browsers and React fail on markup that is nested very deeply.
  it('limits how deeply elements are nested', () => {
    const html = sanitizeUserHtml('<b>'.repeat(20_000));
    expect(html.match(/<b>/g)!.length).toBeLessThanOrEqual(1000);
  });

  it('keeps long posts whole', () => {
    const html = '<p>line<br></p><ul><li>item</li></ul>'.repeat(2000);
    expect(sanitizeUserHtml(html)).toBe(html);
  });
});

describe('htmlToText', () => {
  it('returns escaped text without tags or scripts', () => {
    expect(
      htmlToText('<h1>A</h1><p>b<br>c &lt;i&gt;</p><script>x</script><img src="x">d'),
    ).toBe('A b c &lt;i&gt; d');
  });
});
