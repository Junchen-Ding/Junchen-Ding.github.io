# Junchen Ding's homepage

Source of <https://junchen-ding.github.io/>. Plain HTML, CSS and JavaScript, with
no build step: everything served is in `public/`.

- Content: `public/index.html`
- Colours, type and layout: `public/style.css`
- Animated tab icon: `public/favicon.js`
- Theme switch, navigation and dividers: `public/script.js`

Preview locally, then open <http://localhost:4173>:

```bash
python3 -m http.server 4173 --directory public
```

Every push to `main` publishes `public/` through GitHub Actions.

The signature font is Meddon, under the SIL Open Font License
(`public/fonts/OFL.txt`).
