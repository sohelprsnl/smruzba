# Family keepsake site (R)

Static site for GitHub Pages. HTML5, CSS3 and vanilla JavaScript. No build step needed to host it.

- Public pages: `index.html`, `about.html`, `family.html`, `404.html`. Not indexed (`noindex` on every page, `robots.txt` disallows all).
- `archive.html` opens the family archive. Everything in `archive/` is AES-256-GCM encrypted; the browser derives the key from the family passphrase (PBKDF2-SHA256, 600,000 rounds). Without it the files cannot be read.
- Source for pages: `docs/build_site.py` (kept outside this folder). Source for the archive: `archive-src/` + `tools/build_archive.py` (kept outside this folder, never published).

Designed and built by Md Sohel Rana, sohelprsnl.com.
