// Builds blog/ from posts/*.md, and photography/ from photos/*. Run with: npm run build
// Both output folders are regenerated, so never edit them by hand.
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { parse } from 'node:path';
import { marked } from 'marked';
import sharp from 'sharp';

const THUMBNAIL = 1000, FULL = 2400; // longest side in pixels

const escape = text => text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function page({ title, description = title, current, body }) {
  const link = (href, name) => `<a href="../${href}"${name === current ? ' aria-current="page"' : ''}>${name}</a>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)} | Rodrigue Tavernier</title>
<meta name="description" content="${escape(description)}">
<link rel="stylesheet" href="../style.css">
</head>
<body>
<header class="top">
  <a href="../">Rodrigue Tavernier</a>
  <nav aria-label="Main">
    ${link('blog/', 'Blog')}
    ${link('photography/', 'Photography')}
    ${link('#contact', 'Contact')}
  </nav>
</header>
<main class="page">
${body}
</main>
</body>
</html>
`;
}

// ---- Blog ----
async function readPost(file) {
  const source = (await readFile(`posts/${file}`, 'utf8')).replace(/\r\n/g, '\n');
  const match = source.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) throw new Error(`posts/${file}: must start with a --- block containing title and date`);
  const meta = Object.fromEntries(match[1].split('\n').filter(line => line.includes(':')).map(line => {
    const i = line.indexOf(':');
    return [line.slice(0, i).trim(), line.slice(i + 1).trim().replace(/^(["'])(.*)\1$/, '$2')];
  }));
  if (!meta.title) throw new Error(`posts/${file}: title is missing`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.date) || isNaN(new Date(meta.date))) {
    throw new Error(`posts/${file}: date must look like 2026-12-28`);
  }
  return { ...meta, slug: parse(file).name, html: marked.parse(match[2]) };
}

async function buildBlog() {
  const files = (await readdir('posts')).filter(file => file.endsWith('.md'));
  const posts = (await Promise.all(files.map(readPost)))
    .filter(post => post.draft !== 'true')
    .sort((a, b) => b.date.localeCompare(a.date));
  const time = ({ date }) => `<time datetime="${date}">${new Date(date).toLocaleDateString('en-GB',
    { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</time>`;

  await rm('blog', { recursive: true, force: true });
  await mkdir('blog');
  if (existsSync('posts/images')) await cp('posts/images', 'blog/images', { recursive: true });
  for (const post of posts) {
    await writeFile(`blog/${post.slug}.html`, page({
      title: post.title, description: post.description, current: 'Blog',
      body: `<article class="post">\n<h1>${escape(post.title)}</h1>\n${time(post)}\n${post.html}</article>`,
    }));
  }
  const rows = posts.map(post => `  <li><a href="${encodeURIComponent(post.slug)}.html"><h2>${escape(post.title)}</h2>${time(post)}
    ${post.description ? `<p>${escape(post.description)}</p>` : ''}</a></li>`);
  await writeFile('blog/index.html', page({
    title: 'Blog', current: 'Blog',
    body: '<h1>Blog</h1>\n' + (posts.length
      ? `<ul class="projects">\n${rows.join('\n')}\n</ul>` : '<p class="empty">The first post is on its way.</p>'),
  }));
  console.log(`Blog: ${posts.length} published, ${files.length - posts.length} draft`);
}

// ---- Photography ----
// "02-munich-at-night.jpg" comes second and is captioned "Munich at night".
// Names without a leading number, such as DSC_1234.jpg, get no caption.
function captionOf(name) {
  const words = name.match(/^\d+-(.+)$/)?.[1].replace(/[-_]+/g, ' ') ?? '';
  return words.charAt(0).toUpperCase() + words.slice(1);
}

async function buildPhotography() {
  if (!existsSync('photos')) return console.log('Photography: no photos/ folder here, left unchanged');
  const files = (await readdir('photos')).filter(file => /\.(jpe?g|png|webp|tiff?)$/i.test(file))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));

  await rm('photography', { recursive: true, force: true });
  await mkdir('photography/images', { recursive: true });
  const items = [];
  for (const [i, file] of files.entries()) {
    // Applies the camera's rotation. Metadata, including GPS position, is not copied.
    const resize = (size, output) => sharp(`photos/${file}`).rotate()
      .resize(size, size, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 84 }).toFile(`photography/images/${output}`);
    const id = String(i + 1).padStart(3, '0');
    const { width, height } = await resize(THUMBNAIL, `${id}-small.webp`);
    await resize(FULL, `${id}.webp`);
    const caption = captionOf(parse(file).name);
    items.push(`  <a href="images/${id}.webp" style="--ratio: ${(width / height).toFixed(4)}" data-caption="${escape(caption)}"><img
    src="images/${id}-small.webp" width="${width}" height="${height}" alt="${escape(caption || `Photograph ${i + 1}`)}"${i > 3 ? ' loading="lazy"' : ''}></a>`);
  }
  await writeFile('photography/index.html', page({
    title: 'Photography', current: 'Photography',
    body: `<h1>Photography</h1>
    <p class="intro">I have recently started photography. For now I do not really have my own style, but I do enjoy street photography a lot.
    I also probably like taking pictures of people, more than still objects. Currently shooting with a used Fujifilm XT-3 and 2 lenses (Fuji F2.8 18-55mm | TTARTISAN F1.4 35mm)</p>
    <p class="intro">Open to work on any creative project.</p>
    ` + (items.length ? `<div class="gallery">\n${items.join('\n')}\n</div>
<dialog class="viewer" aria-label="Photo viewer">
  <img alt="">
  <div><p></p><button type="button" data-step="-1">Previous</button><button type="button" data-step="1">Next</button><button type="button" data-close>Close</button></div>
</dialog>
<script src="../gallery.js"></script>` : '<p class="empty">Photos are on their way.</p>'),
  }));
  console.log(`Photography: ${items.length} photos`);
}

await buildBlog();
await buildPhotography();
