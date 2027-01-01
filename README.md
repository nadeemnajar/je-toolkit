# JE Mechanical Toolkit

Static web app (no build step). Open `index.html` locally, or host free on GitHub Pages.

## Deploy on GitHub Pages
1. Create a repository (e.g. `je-toolkit`), upload all these files to the root.
2. Settings -> Pages -> Deploy from branch `main` / root. Open the given URL.
3. In the app: Settings -> enter a *separate private* data repo, branch, and a fine-grained token (Contents: read/write on that repo only).

## Modules
- Estimates (HVAC, VRF, lifts, sprinkler, hydrant, new, repair, maintenance, AMC, CMC) - templates in `templates.js`
- Bill Verification, Work Done Estimate - match office samples; "Load sample" buttons
- Design Tools - tools array in `mod-design.js`
- Saved Work, Rate Library, Settings

- Return Indent (`mod-indent.js`): list of unserviceable / obsolete items on an A4 landscape sheet, as per the office sample; totals and years of service are worked out.

## Font
Preview, Word and PDF use Latin Modern Roman (the LaTeX font), bundled in `latex-fonts.js` and embedded in Word files. GUST Font License.

## Extending
- New tool/page: create `mod-xxx.js` calling `JE.register({id,title,icon,group,render(el,rec)})`, add a `<script>` line in `index.html`.
- New calculator: add an object to `TOOLS` in `mod-design.js` (or `JE.registerDesignTool`).
- New document type: use `JE.editor(el,{type,defaults,form,doc},rec)`; `doc()` returns blocks rendered to preview / Word / PDF.
- Data format changes: bump `JE.schema` in `util.js` and add `JE.migrations[oldVersion]`.

Calculators are preliminary aids: verify tables/values against current IS / NBC editions and tender specifications.

## Drawing
- 2D Drawing (`mod-draw2d.js`): line / rect / circle / text / dimension / symbols, snap, undo, pan-zoom; PNG / Word / PDF export as an A4 landscape sheet with an editable title block; SVG and DXF. Includes oxygen plant (PSA / LMO / manifold) symbols, listed as “O2:” in the Symbol list.
- 3D Model (`mod-draw3d.js`): boxes, cylinders, pipes, spheres, presets; Z-up, metres; export image + object schedule. Uses three.js loaded from CDN on demand.

## Tender documents
`tender-app.html` is the stand-alone tender generator, embedded by `mod-tender.js` in an iframe. A small bridge script at the end of that file lets the toolkit save / restore all fields (type of work, parameters, clauses, schedule rows, logo). Update the generator by replacing the file and keeping the bridge `<script>` block before `</body>`.

## Projects
`mod-projects.js`: register of works with allotment no. / date, firm and record numbers. "Fill form" in Estimate, Work Done, Bill Verification and Damage Report pulls from it. "Sync with GitHub" merges it across computers (`projects/projects.json`); CSV import / export.

Bill Verification has tick-box lines for amount verified (previous / including present), dates of start and completion, and CC-wise bills with amounts released; “Save this CC to project” carries them to the next bill.

## Work Done Estimate → Bill Verification
“Convert to Bill Verification” (or the picker in Bill Verification) carries over bill no. and date, amount, work, agency, order reference and GST.

## Work Done Estimate – GST
Add on top, inclusive, or none; CGST+SGST or IGST. Each deduction is applied before GST (discount) or after GST (TDS, penalty).

## Importing drawings (`import.js`)
- 2D: DXF (ASCII), SVG, PDF / photo as a background (set scale, then trace), saved drawing JSON.
- 3D: STL, OBJ, DXF (flat plans can be raised into walls), or the current 2D drawing.
- Not supported: DWG, SKP, STEP, IFC (export to a format above). DXF hatches are skipped.
- Very large drawings may exceed browser storage; keep the original file.
