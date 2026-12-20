# JE Mechanical Toolkit

Static web app (no build step). Open `index.html` locally, or host free on GitHub Pages.

## Deploy on GitHub Pages
1. Create a repository (e.g. `je-toolkit`), upload all these files to the root.
2. Settings -> Pages -> Deploy from branch `main` / root. Open the given URL.
3. In the app: Settings -> enter a *separate private* data repo, branch, and a fine-grained token (Contents: read/write on that repo only).

## Modules
- Estimates (HVAC, VRF, lifts, sprinkler, hydrant, new, repair, maintenance, AMC, CMC) - templates in `templates.js`
- Damage Report & Estimate (`mod-damage.js`) - one record / one file: page 1 Damage Report, page 2 its Estimate (Word / PDF / Print give both together). Heading and name are generic; AMC lists are an optional helper only. The `{t:'pb'}` page-break block was added to `docmodel.js`.
- Bill Verification, Work Done Estimate - match office samples; "Load sample" buttons
- Design Tools - tools array in `mod-design.js`
- Saved Work, Rate Library, Settings

## Extending
- New tool/page: create `mod-xxx.js` calling `JE.register({id,title,icon,group,render(el,rec)})`, add a `<script>` line in `index.html`.
- New calculator: add an object to `TOOLS` in `mod-design.js` (or `JE.registerDesignTool`).
- New document type: use `JE.editor(el,{type,defaults,form,doc},rec)`; `doc()` returns blocks rendered to preview / Word / PDF.
- Data format changes: bump `JE.schema` in `util.js` and add `JE.migrations[oldVersion]`.

Calculators are preliminary aids: verify tables/values against current IS / NBC editions and tender specifications.

## Drawing
- 2D Drawing (`mod-draw2d.js`): line / rect / circle / text / dimension / symbols, snap, undo, pan-zoom; export PNG sheet with title block, SVG, DXF, Word, PDF.
- 3D Model (`mod-draw3d.js`): boxes, cylinders, pipes, spheres, presets; Z-up, metres; export image + object schedule. Uses three.js loaded from CDN on demand.

## Tender documents
`tender-app.html` is the stand-alone tender generator, embedded by `mod-tender.js` in an iframe. A small bridge script at the end of that file lets the toolkit save / restore all fields (type of work, parameters, clauses, schedule rows, logo). Update the generator by replacing the file and keeping the bridge `<script>` block before `</body>`.
