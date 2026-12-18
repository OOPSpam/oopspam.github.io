var gulp = require('gulp');
var nunjucksRender = require('gulp-nunjucks-render');
var sitemap = require('gulp-sitemap');
const request = require('request');
const data = require('gulp-data');
const fs = require('fs');
const path = require('path');
const syncRequest = require('sync-request');
const replace = require('gulp-replace');


const { promisify } = require('util');

const requestPromise = promisify(request);

// Add a delay function
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

require('dotenv').config();

// ---- SEO helpers used by the build task ----
const SITE_URL = 'https://www.oopspam.com';

// Canonical URL for a page in /pages. Keeps the casing of a file that is already published
// (e.g. compare/reCaptcha-vs-hCaptcha.html), because live URLs are case-sensitive.
function canonicalUrlFor(relPath) {
    const rel = relPath.split(path.sep).join('/');
    if (rel === 'index.html') return SITE_URL + '/';
    if (rel.endsWith('/index.html')) return SITE_URL + '/' + rel.slice(0, -'index.html'.length);
    const dir = path.posix.dirname(rel);
    let base = path.posix.basename(rel);
    const outDir = path.join(__dirname, dir);
    if (fs.existsSync(outDir)) {
        const live = fs.readdirSync(outDir).find(f => f.toLowerCase() === base.toLowerCase());
        if (live) base = live;
    }
    return SITE_URL + '/' + (dir === '.' ? '' : dir + '/') + base.replace(/\.html$/, '');
}

const HTML_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—', rarr: '→', larr: '←', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', times: '×', middot: '·', minus: '−' };
function htmlToText(html) {
    return html
        .replace(/<[^>]+>/g, ' ')
        .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
            if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
            return HTML_ENTITIES[e] !== undefined ? HTML_ENTITIES[e] : m;
        })
        .replace(/\s+/g, ' ')
        .trim();
}

// FAQPage structured data built from the <details><summary> questions inside <section id="faq">.
// Skipped when the page already has FAQPage markup.
function faqSchemaFor(html) {
    if (html.includes('"FAQPage"')) return '';
    const section = html.match(/<section[^>]*id=["']faq["'][\s\S]*?<\/section>/i);
    if (!section) return '';
    const items = [];
    const re = /<details[^>]*>\s*<summary[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/gi;
    let m;
    while ((m = re.exec(section[0]))) {
        const question = htmlToText(m[1]);
        const answer = htmlToText(m[2]);
        if (question && answer) items.push({ '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer } });
    }
    if (!items.length) return '';
    const json = JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items }, null, 2).replace(/</g, '\\u003c');
    return '<script type="application/ld+json">\n' + json + '\n</script>\n';
}

// Adds a canonical tag when a page doesn't set one, warns when a hand-written one doesn't match
// the published URL, and appends FAQPage data.
function addSeoTags(html, relPath) {
    const url = canonicalUrlFor(relPath);
    const existing = html.match(/<link[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i);
    if (!existing) {
        html = html.replace(/<\/head>/i, '  <link rel="canonical" href="' + url + '" />\n</head>');
    } else if (existing[1] !== url) {
        console.warn('[seo] ' + relPath + ': canonical is ' + existing[1] + ' but the page is published at ' + url);
    }
    const faq = faqSchemaFor(html);
    if (faq) html = html.replace(/<\/body>/i, faq + '</body>');
    return html;
}

// Zapier apps listed on /integrations/. Saved by the integrationMulti task so that
// `gulp build` can render the full list without calling the Zapier API.
const ZAPIER_APPS_FILE = path.join(__dirname, 'data', 'zapier-apps.json');

// Zapier's imgix host (zapier-images.imgix.net) now answers most hotlinked logos with
// HTTP 402. The same files are served from cdn.zapier.com, so always point there.
function zapierImg(url) {
    return (url || '').replace(/^https:\/\/zapier-images\.imgix\.net(\/storage\/[^?]+).*$/, 'https://cdn.zapier.com$1');
}
function loadZapierApps() {
    if (!fs.existsSync(ZAPIER_APPS_FILE)) {
        console.warn('[build] data/zapier-apps.json not found: /integrations/ will have no Zapier apps');
        return [];
    }
    return JSON.parse(fs.readFileSync(ZAPIER_APPS_FILE, 'utf8'));
}

gulp.task('build', function () {
    const zapierApps = loadZapierApps();
    // Gets .html and .nunjucks files in pages
    return gulp.src('pages/**/*.+(html|nunjucks)')
        // Data for templates (the Zapier app list on pages/integrations/index.html)
        .pipe(data(function () {
            return {
                appsData1: zapierApps,
                integrationsHidden: Array.from(loadIntegrationsNoindex()).concat(Object.keys(loadIntegrationsCanonical())),
                integrationCategories: readJson('integrations-categories.json', {}),
                integrationGuides: readJson('integrations-guides.json', { articles: {}, hubs: {} }),
                listCleanup: readJson('list-cleanup.json', {}),
                latestPosts: readJson('latest-posts.json', []),
                // Make, n8n and Bubble landing pages (templates/platform-page.njk)
                platforms: readJson('platforms.json', {}),
                // Ratings and review quotes for /reviews and the form-plugin pages (built by gen/make_reviews.py)
                reviewsData: readJson('reviews.json', {})
            };
        }))
        // Renders template with nunjucks
        .pipe(nunjucksRender({
            path: ['templates']
        }))
        // Adds missing canonical tags and FAQPage structured data (see addSeoTags above)
        .pipe(replace(/^[\s\S]+$/, function (html) {
            return addSeoTags(html, this.file.relative);
        }))
        // output files in app folder
        .pipe(gulp.dest('./'))
});


// Generate Sitemap.xml
// Homepage "Read the latest": the 3 newest posts from the blog repo next to this one (../oopspam-blog).
// Run `npx gulp blogLatest` after publishing a post; it writes data/latest-posts.json, which the build reads.
gulp.task('blogLatest', function (done) {
    const dir = path.join(__dirname, '..', 'oopspam-blog', '_posts');
    if (!fs.existsSync(dir)) { console.warn('[blogLatest] ' + dir + ' not found; keeping data/latest-posts.json'); return done(); }
    const field = (fm, key) => { const m = fm.match(new RegExp('^' + key + ':\\s*(.+)$', 'm')); return m ? m[1].trim().replace(/^["']|["']$/g, '') : ''; };
    const posts = fs.readdirSync(dir).filter(f => /^\d{4}-\d{2}-\d{2}-.+\.(md|markdown|html)$/.test(f)).map(f => {
        const src = fs.readFileSync(path.join(dir, f), 'utf8');
        const fm = (src.match(/^---\n([\s\S]*?)\n---/) || [, ''])[1];
        if (/^published:\s*false/m.test(fm)) return null;
        const slug = field(fm, 'permalink').replace(/^\/|\/$/g, '') || f.replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/\.[a-z]+$/, '');
        const d = new Date(f.slice(0, 10) + 'T12:00:00Z');
        const label = d.getUTCDate() + ' ' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getUTCMonth()] + ' ' + d.getUTCFullYear();
        return { date: f.slice(0, 10), label: label, title: field(fm, 'title'), image: field(fm, 'image').replace(/^\//, SITE_URL + '/'), url: '/blog/' + slug };
    }).filter(p => p && p.title).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
    writeJson('latest-posts.json', posts);
    console.log('[blogLatest] ' + posts.map(p => p.date + ' ' + p.title).join('\n             '));
    done();
});

gulp.task('sitemap', function () {
    var sources = [
        '*.html',
        './tools/*.html',
        './compare/*.html',
        './integrations/*.html',
        './integrations/zapier/*.html',
        './reviews/*.html',
        './wordpress/*.html'
    ];
    const through2 = require('through2');
    return gulp.src(sources, { base: './' })
        // Leave out pages that ask search engines not to index them
        .pipe(through2.obj(function (file, enc, cb) {
            const html = file.contents.toString('utf8');
            if (/<meta name="robots" content="noindex/i.test(html)) return cb();
            const canon = html.match(/<link[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i);
            if (canon && canon[1] !== canonicalUrlFor(file.relative)) return cb();
            cb(null, file);
        }))
        .pipe(sitemap({
            siteUrl: 'https://www.oopspam.com'
        }))
        .pipe(replace('.html', ''))
        .pipe(gulp.dest('./'))
});


// ---- Zapier integration pages (/integrations/spam-protection-for-<app>) ----
// Pages live under /integrations/zapier/. Cloudflare 301s the old /integrations/spam-protection-for-*
// addresses there with one wildcard redirect rule.
// Every page is rendered from data by `npx gulp integrationsBuild`:
//   data/zapier-apps.json             apps from the Zapier API (saved by integrationsFetch)
//   data/zapier-templates.json        each app's first Oopspam Zap template, or null
//   data/integrations-categories.json wording and example messages per Zapier category
//   data/integrations-content.json    hand-written sections for some apps
//   data/integrations-guides.json     blog guides shown on the pages and hubs
//   data/integrations-noindex.json    apps whose page asks search engines not to index it
//   data/integrations-canonical.json  apps whose page points to one of our own pages instead
//   data/integrations-renamed.json    old slug -> new slug, for apps Zapier renamed
// `npx gulp integrationMulti` fetches the apps, then builds the pages, hubs and sitemap.
const DATA_DIR = path.join(__dirname, 'data');
const INTEGRATIONS_DIR = path.join(__dirname, 'integrations', 'zapier');
function readJson(name, fallback) {
    const file = path.join(__dirname, 'data', name);
    return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback;
}
const writeJson = (name, value) => fs.writeFileSync(path.join(DATA_DIR, name), JSON.stringify(value, null, 1) + '\n');
function loadIntegrationsNoindex() { return new Set(readJson('integrations-noindex.json', [])); }
function loadIntegrationsCanonical() { return readJson('integrations-canonical.json', {}); }

const HUB_CATEGORIES = ['forms', 'crm', 'customer-support', 'cms', 'reviews'];
function categoryOf(app) {
    return (app.categories || []).map(c => c.slug).find(c => HUB_CATEGORIES.includes(c)) || 'other';
}

function integrationNunjucks() {
    const env = new nunjucksRender.nunjucks.Environment(new nunjucksRender.nunjucks.FileSystemLoader(path.join(__dirname, 'templates')), { autoescape: true });
    return env;
}

function pickGuides(keys, guides, max = 3) {
    const out = [];
    for (const k of keys) {
        const g = guides.articles[k];
        if (g && !out.includes(g)) out.push(g);
        if (out.length === max) break;
    }
    return out;
}

function integrationPageContext(app, d) {
    const catKey = categoryOf(app);
    const cat = d.categories[catKey];
    const content = d.content[app.slug] || null;
    const name = (content && content.name) || app.title;
    const tpl = d.templates[app.slug] || null;
    const ownUrl = `${SITE_URL}/integrations/zapier/spam-protection-for-${app.slug}`;
    const zapierUrl = `https://zapier.com/apps/${app.slug}/integrations/oopspam`;
    const steps = tpl && tpl.steps || [];
    const trig = steps[0];
    const last = steps.length > 2 ? steps[steps.length - 1] : null;
    const hub = cat.hub;

    const flow = {
        label: `${name} → Oopspam → Filter → ${last ? last.app : 'your next step'}`,
        item: cat.item,
        itemPlural: cat.itemPlural,
        trigger: { app: name, image: app.image, step: trig ? trig.label : cat.trigger },
        dest: last
            ? { app: last.app, image: zapierImg(last.image), step: last.label, what: cat.dest.what, done: cat.dest.done }
            : cat.dest,
        examples: cat.examples,
        templateNote: tpl ? 'The four steps match the ready-made Zap template.' : ''
    };
    const setup = {
        name,
        triggerStep: trig ? trig.label : cat.trigger,
        triggerExact: !!trig,
        item: cat.item,
        contentHint: content ? capitalise(content.contentHint) + '.' : `The message, comments or description field of the ${cat.item}.`,
        emailHint: content ? capitalise(content.emailHint) + '.' : `The sender's email address.`,
        noIP: !!(content && content.noIP),
        context: cat.context,
        appImage: app.image,
        dest: flow.dest,
        template: tpl ? { url: tpl.url, title: tpl.title } : null,
        zapierUrl
    };
    const faq = content ? content.faq.slice() : [];
    faq.push(
        [`Does this delete spam from ${name}?`, `No. ${name} keeps every ${cat.item}. The Zap only decides what goes on to your other tools.`],
        ['What does the Oopspam step return?', 'A spam score from 0 to 6 and a report of which checks matched. Treat 3 and above as spam in your Filter step.'],
        ['Does Oopspam store the messages it checks?', 'No, unless you turn on <b>Log submissions to Oopspam</b> in the step. Then you can review them in your Oopspam dashboard.']
    );
    if (!content) faq.unshift(['Does it cost extra?', 'Oopspam includes 40 free checks a month, and each Zap run uses one. Paid plans start when you need more; your Zapier plan is separate.']);

    const guideKeys = (d.guides.byApp[app.slug] || []).concat(d.guides.byCategory[catKey] || d.guides.byCategory.other);
    const crumbs = [{ name: 'Integrations', item: `${SITE_URL}/integrations/` }, { name: 'Zapier', item: `${SITE_URL}/integrations/zapier/` }];
    if (hub) crumbs.push({ name: hub.name, item: SITE_URL + hub.url });
    crumbs.push({ name, item: ownUrl });

    const what = { forms: 'form submission', crm: 'new lead', 'customer-support': 'new ticket', cms: 'form submission', reviews: 'new review', other: 'new entry' }[catKey];
    return {
        page: {
            title: `Spam protection for ${name} with Zapier | Oopspam`,
            description: `Check every ${what} from ${name} for spam in Zapier. The Oopspam step scores it 0–6 and a Filter stops spam before it reaches ${cat.destShort}.`,
            url: ownUrl,
            canonical: d.canonical[app.slug] || ownUrl,
            noindex: d.noindex.has(app.slug),
            breadcrumbs: {
                '@context': 'https://schema.org', '@type': 'BreadcrumbList',
                itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.item }))
            }
        },
        app, name, cat, hub, flow, setup, faq, zapierUrl,
        template: setup.template,
        content: content && Object.assign({ updated: '15 December 2026' }, content),
        guides: pickGuides(guideKeys, d.guides)
    };
}
function capitalise(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

function loadIntegrationData() {
    return {
        apps: loadZapierApps(),
        templates: readJson('zapier-templates.json', {}),
        categories: readJson('integrations-categories.json', {}),
        content: readJson('integrations-content.json', {}),
        guides: readJson('integrations-guides.json', { articles: {}, byApp: {}, byCategory: {} }),
        noindex: loadIntegrationsNoindex(),
        canonical: loadIntegrationsCanonical(),
        renamed: readJson('integrations-renamed.json', {})
    };
}

// Renders every app page, the redirect stubs for renamed apps, and lists pages for apps
// Zapier no longer has. Pass --prune to delete those.
gulp.task('integrationsBuild', function (done) {
    const d = loadIntegrationData();
    const env = integrationNunjucks();
    const keep = new Set();
    let pages = 0, unique = 0;
    for (const app of d.apps) {
        const file = `spam-protection-for-${app.slug}.html`;
        let html = env.render('integration-page.njk', integrationPageContext(app, d));
        const faq = faqSchemaFor(html);
        if (faq) html = html.replace(/<\/body>/i, faq + '</body>');
        fs.writeFileSync(path.join(INTEGRATIONS_DIR, file), html);
        keep.add(file);
        pages++;
        if (d.content[app.slug]) unique++;
    }
    for (const [from, to] of Object.entries(d.renamed)) {
        const target = d.apps.find(a => a.slug === to);
        if (!target) continue;
        const file = `spam-protection-for-${from}.html`;
        fs.writeFileSync(path.join(INTEGRATIONS_DIR, file), env.render('integration-moved.njk', { name: target.title, to: `${SITE_URL}/integrations/zapier/spam-protection-for-${to}` }));
        keep.add(file);
    }
    const orphans = fs.readdirSync(INTEGRATIONS_DIR).filter(f => f.startsWith('spam-protection-for-') && !keep.has(f));
    if (orphans.length && process.argv.includes('--prune')) orphans.forEach(f => fs.unlinkSync(path.join(INTEGRATIONS_DIR, f)));
    const indexed = d.apps.filter(a => !d.noindex.has(a.slug) && !d.canonical[a.slug]).length;
    console.log(`[integrationsBuild] ${pages} pages (${indexed} indexed, ${unique} with their own section), ${Object.keys(d.renamed).length} redirects` +
        (orphans.length ? `, ${orphans.length} pages for apps no longer on Zapier ${process.argv.includes('--prune') ? 'deleted' : '(run with --prune to delete)'}` : ''));
    done();
});

// Fetches the apps (and their first Oopspam Zap template) from the Zapier API.
// New apps are added to data/integrations-noindex.json until they show search demand.
gulp.task('integrationsFetch', async function () {
    const clientId = process.env.CLIENT_ID;
    if (!clientId) throw new Error('CLIENT_ID is missing from .env');
    const pagesPerCategory = { 'customer-support': 2, reviews: 1, forms: 3, cms: 2, crm: 9 };
    const found = [];
    for (const [category, pages] of Object.entries(pagesPerCategory)) {
        for (let page = 1; page <= pages; page++) {
            const res = await requestPromise(`https://api.zapier.com/v1/apps?client_id=${clientId}&category=${category}&page=${page}`);
            if (res.statusCode !== 200) throw new Error(`Zapier API answered ${res.statusCode} for ${category} page ${page}`);
            const objects = JSON.parse(res.body).objects || [];
            console.log(`[integrationsFetch] ${category} page ${page}: ${objects.length} apps`);
            found.push(...objects);
        }
    }
    if (!found.length) throw new Error('Zapier returned no apps; nothing saved');

    const templates = readJson('zapier-templates.json', {});
    const seen = new Set();
    const apps = [];
    for (const app of found) {
        if (seen.has(app.slug)) continue;
        seen.add(app.slug);
        apps.push({ slug: app.slug, title: app.title, image: zapierImg(app.image), description: app.description, categories: (app.categories || []).map(c => ({ slug: c.slug })) });
        if (app.slug in templates || !app.links || !app.links['mutual:zap_templates']) continue;
        const url = app.links['mutual:zap_templates'].replace('referer=None', `client_id=${clientId}`);
        for (let tries = 3; tries > 0; tries--) {
            const res = syncRequest('GET', url);
            if (res.statusCode === 429) { await delay(6000); continue; }
            if (res.statusCode !== 200) { console.warn(`[integrationsFetch] templates for ${app.slug}: ${res.statusCode}`); break; }
            const body = res.getBody('utf8');
            const list = body && body.trim() ? JSON.parse(body) : [];
            const t = Array.isArray(list) && list[0] && list[0].steps ? list[0] : null;
            templates[app.slug] = t ? { title: t.title, url: t.url, steps: t.steps.map(s => ({ app: s.title, label: s.label, image: zapierImg(s.image) })) } : null;
            break;
        }
        await delay(500);
    }

    const before = new Set(loadZapierApps().map(a => a.slug));
    const noindex = loadIntegrationsNoindex();
    const added = apps.filter(a => !before.has(a.slug));
    added.forEach(a => noindex.add(a.slug));
    const removed = [...before].filter(s => !seen.has(s));
    fs.writeFileSync(ZAPIER_APPS_FILE, JSON.stringify(apps, null, 1));
    writeJson('zapier-templates.json', templates);
    writeJson('integrations-noindex.json', [...noindex].sort());
    console.log(`[integrationsFetch] ${apps.length} apps saved: ${added.length} new (noindexed), ${removed.length} no longer on Zapier` +
        (removed.length ? `: ${removed.slice(0, 20).join(', ')}${removed.length > 20 ? ', …' : ''}` : ''));
});

gulp.task('integrationMulti', gulp.series('integrationsFetch', 'integrationsBuild', 'build', 'sitemap'));
