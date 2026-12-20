/* mod-design.js – Design / calculation tools (Indian practice).
   To add a tool: push one object into TOOLS below:
     { id, group, title, refs, desc, inputs:[{k,l,u,d,t:'sel',o:[[value,label]],h:'hint'}], calc(v) -> {rows:[[label,value,unit,highlight?]], tables:[{title,head,rows}], notes:[], warn:[]} }
   All tools are PRELIMINARY aids – the designer must verify against the current edition of the cited IS / NBC clauses,
   the tender specification and the manufacturer's data. */
(function () {
  const JE = window.JE, h = JE.h;
  const fx = (x, d = 2) => (isFinite(x) ? Number(x).toFixed(d) : '-');
  const up = (x, arr) => arr.find((a) => a >= x - 1e-9);
  const MOTORS = [0.37, 0.55, 0.75, 1.1, 1.5, 2.2, 3.7, 5.5, 7.5, 11, 15, 18.5, 22, 30, 37, 45, 55, 75, 90, 110, 132, 160, 200, 250, 315];
  // approximate internal diameters, MS tubes heavy class (IS 1239 Pt 1 / IS 3589) – confirm with supplier
  const PIPES = [[15, 14.9], [20, 20.5], [25, 25.7], [32, 34.4], [40, 39.3], [50, 51.3], [65, 67.1], [80, 79.2], [100, 103.5], [125, 128.9], [150, 154.3], [200, 206.5], [250, 260.4], [300, 311.3]];
  const HAZ = {
    lh: { n: 'Light hazard', d: 2.25, a: 84, cov: 21, sp: 4.6, dur: 30, hose: 225 },
    oh1: { n: 'Ordinary hazard – Group I', d: 5.0, a: 72, cov: 12, sp: 4.0, dur: 60, hose: 450 },
    oh2: { n: 'Ordinary hazard – Group II', d: 5.0, a: 144, cov: 12, sp: 4.0, dur: 60, hose: 450 },
    oh3: { n: 'Ordinary hazard – Group III', d: 5.0, a: 216, cov: 12, sp: 4.0, dur: 60, hose: 450 },
    custom: { n: 'Custom (enter below)', d: 0, a: 0, cov: 9, sp: 3.7, dur: 90, hose: 725 }
  };
  const REFS_FIRE = 'IS 15105 (sprinklers), IS 3844 (hydrants), NBC 2016 Part 4';

  const TOOLS = [
    /* ================= FIRE ================= */
    {
      id: 'pipe', group: 'Fire fighting', title: 'Pipe sizing – Hazen-Williams', refs: REFS_FIRE + ', IS 1239 / IS 3589',
      desc: 'Velocity and friction loss for MS pipes of every standard size; picks smallest size within velocity limit.',
      inputs: [
        { k: 'q', l: 'Flow', u: 'lpm', d: 2280 }, { k: 'c', l: 'Hazen-Williams C', t: 'sel', d: '120', o: [['100', '100 – black steel (dry) / cast iron'], ['120', '120 – black steel (wet) / GI'], ['140', '140 – copper']] },
        { k: 'len', l: 'Straight pipe length', u: 'm', d: 100 }, { k: 'fit', l: 'Allowance for fittings & valves', u: '% of length', d: 25 },
        { k: 'vmax', l: 'Max. permissible velocity', u: 'm/s', d: 3, h: 'Typical design limit for fire mains ≈ 3 m/s (suction lines lower) – follow your specification.' }
      ],
      calc(v) {
        if (v.q <= 0) return { warn: ['Enter flow > 0'] };
        let rec = null; const rows = [];
        for (const [dn, id] of PIPES) {
          const vel = (21.22 * v.q) / (id * id);
          const loss = (6.05e5 * Math.pow(v.q, 1.85)) / (Math.pow(v.c, 1.85) * Math.pow(id, 4.87));   // bar per m
          const tot = loss * v.len * (1 + v.fit / 100);
          const ok = vel <= v.vmax;
          if (ok && !rec) rec = { dn, id, vel, loss, tot };
          rows.push([dn, id, fx(vel), fx(loss * 100, 3), fx(tot, 3), fx(tot * 10.197), ok ? 'OK' : 'High velocity']);
        }
        const out = { tables: [{ title: 'All sizes (heavy class, approx. internal diameter)', head: ['DN mm', 'ID mm', 'Vel m/s', 'Loss bar/100 m', 'Total loss bar', 'Total loss m', 'Status'], rows }], notes: ['p = 6.05×10^5 · Q^1.85 / (C^1.85 · d^4.87)  bar/m  (Q in lpm, d in mm).', 'Check suction-side velocity limits and pump manufacturer requirements separately.'] };
        out.rows = rec ? [['Recommended size', 'DN ' + rec.dn, 'mm', 1], ['Velocity', fx(rec.vel), 'm/s'], ['Friction loss (incl. fittings)', fx(rec.tot, 3), 'bar'], ['Friction loss (incl. fittings)', fx(rec.tot * 10.197), 'm head']] : [['Recommended size', 'None up to DN 300', '', 1]];
        if (!rec) out.warn = ['No standard size meets the velocity limit – use parallel runs or relax the limit.'];
        return out;
      }
    },
    {
      id: 'pump', group: 'Fire fighting', title: 'Pump head, power & motor rating', refs: 'IS 1520 (centrifugal pumps), IS 12615 (energy-efficient motors), IS 15105 / IS 3844',
      desc: 'Total head, hydraulic / shaft power and standard motor size for any pump duty.',
      inputs: [
        { k: 'q', l: 'Flow', u: 'lpm', d: 2280 }, { k: 'st', l: 'Static head (suction to highest outlet)', u: 'm', d: 30 }, { k: 'fr', l: 'Pipe friction loss', u: 'm', d: 8 },
        { k: 'fit', l: 'Allowance on friction for fittings', u: '%', d: 10 }, { k: 'res', l: 'Residual pressure required at outlet', u: 'bar', d: 3.5 },
        { k: 'eta', l: 'Pump efficiency', u: '%', d: 65 }, { k: 'mar', l: 'Motor margin over shaft power', u: '%', d: 15 }
      ],
      calc(v) {
        const H = v.st + v.fr * (1 + v.fit / 100) + v.res * 10.197;
        const qh = v.q * 0.06, hyd = (qh * H) / 367, sh = hyd / (v.eta / 100), mot = sh * (1 + v.mar / 100), std = up(mot, MOTORS);
        return { rows: [['Total dynamic head', fx(H, 1), 'm', 1], ['Flow', fx(qh, 1), 'm³/h'], ['Hydraulic power', fx(hyd), 'kW'], ['Shaft power', fx(sh), 'kW'], ['Motor required', fx(mot), 'kW'], ['Standard motor rating', std ? std + ' kW  (' + fx(std * 1.341, 1) + ' HP)' : 'above 315 kW', '', 1]],
          notes: ['Power = Q(m³/h) × H(m) / (367 × η). 1 bar = 10.197 m of water.', 'Select the pump so duty point lies near BEP and the motor is non-overloading to 150% of rated flow where the specification requires (fire pumps).'] };
      }
    },
    {
      id: 'sprk', group: 'Fire fighting', title: 'Sprinkler system – demand & storage', refs: 'IS 15105, NBC 2016 Part 4',
      desc: 'Design flow (density × area), sprinkler count, remote head pressure, pump duty and water storage.',
      inputs: [
        { k: 'haz', l: 'Occupancy / hazard class', t: 'sel', d: 'oh1', o: Object.entries(HAZ).map(([k, x]) => [k, x.n]), h: 'Class of occupancy must be assessed per IS 15105 Annex / NBC. Values below are the usual starting points.' },
        { k: 'dens', l: 'Design density (custom only)', u: 'mm/min', d: 5 }, { k: 'area', l: 'Design area of operation (custom only)', u: 'm²', d: 144 },
        { k: 'dur', l: 'Duration override (0 = default for class)', u: 'min', d: 0 }, { k: 'hose', l: 'Hose / hydrant allowance override (0 = default)', u: 'lpm', d: 0 },
        { k: 'floor', l: 'Floor area to be protected', u: 'm²', d: 1000 }, { k: 'K', l: 'Sprinkler K-factor', u: 'lpm/√bar', d: 80 },
        { k: 'ht', l: 'Highest sprinkler above pump', u: 'm', d: 20 }, { k: 'fr', l: 'Pipe friction loss to remote area', u: 'bar', d: 1.0 }, { k: 'av', l: 'Alarm valve & fittings loss', u: 'bar', d: 0.3 }
      ],
      calc(v) {
        const z = HAZ[v.haz] || HAZ.oh1;
        const d = v.haz === 'custom' ? v.dens : z.d, a = v.haz === 'custom' ? v.area : z.a;
        const dur = v.dur > 0 ? v.dur : z.dur, hose = v.hose > 0 ? v.hose : z.hose;
        const qd = d * a, qt = qd + hose;
        const qs = d * z.cov, pr = Math.max(0.5, Math.pow(qs / v.K, 2));
        const nDesign = Math.ceil(a / z.cov), nFloor = Math.ceil(v.floor / z.cov);
        const pbar = v.ht / 10.197 + v.fr + v.av + pr, pm = pbar * 10.197;
        const pump = up(qt, [450, 900, 1400, 1800, 2280, 2850, 3400, 4500]);
        const stor = (qt * dur) / 1000;
        return { rows: [['Design density', fx(d), 'mm/min'], ['Design area', fx(a, 0), 'm²'], ['Sprinkler flow (density × area)', fx(qd, 0), 'lpm'], ['Hose allowance', fx(hose, 0), 'lpm'], ['Total demand', fx(qt, 0), 'lpm', 1],
          ['Sprinklers in design area (min.)', nDesign, 'nos'], ['Sprinklers for floor (min.)', nFloor, 'nos'], ['Max. coverage / spacing per head', z.cov + ' m² / ' + z.sp + ' m', ''],
          ['Pressure at most remote sprinkler', fx(pr, 2), 'bar'], ['Pump discharge pressure', fx(pbar, 2) + ' (' + fx(pm, 1) + ' m)', 'bar', 1], ['Suggested pump rating', pump ? pump + ' lpm' : 'above 4500 lpm – split / multiple pumps', '', 1],
          ['Duration', dur, 'min'], ['Water storage required', fx(stor, 1), 'm³', 1]],
        notes: ['Per-head flow q = d × coverage; min. head pressure = (q/K)², not less than 0.5 bar.', 'Verify density/area/duration, hose allowance, tank sharing with hydrant system and standby requirement against IS 15105 and NBC 2016 Part 4 for the actual occupancy.', 'Final design needs a hydraulic calculation of the remote area (pipe-by-pipe).'] };
      }
    },
    {
      id: 'hyd', group: 'Fire fighting', title: 'Hydrant / wet-riser system – demand & storage', refs: 'IS 3844, NBC 2016 Part 4',
      desc: 'Pump duty, head and storage for internal / external hydrants.',
      inputs: [
        { k: 'nh', l: 'Hydrants operating simultaneously', u: 'nos', d: 3 }, { k: 'qh', l: 'Flow per landing valve / hydrant', u: 'lpm', d: 900, h: 'Typical: 900 lpm per hydrant; check IS 3844 / NBC table for building height & occupancy.' },
        { k: 'hr', l: 'Hose-reel allowance', u: 'lpm', d: 0 }, { k: 'dur', l: 'Duration of supply', u: 'min', d: 60 },
        { k: 'ht', l: 'Highest landing valve above pump', u: 'm', d: 30 }, { k: 'fr', l: 'Pipe friction loss (from pipe tool)', u: 'bar', d: 0.8 }, { k: 'res', l: 'Residual pressure at remotest outlet', u: 'bar', d: 3.5, h: 'Typically 3.5 bar at the topmost / remotest landing valve – verify.' },
        { k: 'tt', l: 'Terrace tank capacity (if provided)', u: 'm³', d: 0 }, { k: 'eta', l: 'Pump efficiency', u: '%', d: 65 }, { k: 'jk', l: 'Jockey pump flow', u: 'lpm', d: 180, h: 'Typical 180 lpm; size to make up leakage.' }
      ],
      calc(v) {
        const q = v.nh * v.qh + v.hr, stor = (q * v.dur) / 1000, pbar = v.ht / 10.197 + v.fr + v.res, H = pbar * 10.197;
        const kw = (q * 0.06 * H) / 367 / (v.eta / 100), mot = up(kw * 1.15, MOTORS), pump = up(q, [450, 900, 1400, 1800, 2280, 2850, 3400, 4500]);
        return { rows: [['Total hydrant demand', fx(q, 0), 'lpm', 1], ['Suggested pump rating', pump ? pump + ' lpm' : 'above 4500 lpm – multiple pumps', '', 1], ['Pump discharge pressure', fx(pbar, 2), 'bar'], ['Pump head', fx(H, 1), 'm'], ['Shaft power', fx(kw), 'kW'], ['Motor (15% margin)', mot ? mot + ' kW' : '>315 kW', ''],
          ['Water storage for duration', fx(stor, 1), 'm³'], ['Less terrace tank', fx(v.tt, 1), 'm³'], ['Underground tank (net)', fx(Math.max(0, stor - v.tt), 1), 'm³', 1], ['Jockey pump', fx(v.jk, 0) + ' lpm', ''] ],
        notes: ['NBC 2016 Part 4 prescribes minimum capacities by building type / height (e.g. fixed UG tank & terrace tank, standby pump, diesel back-up) – compare the result with the table applicable to the occupancy.', 'Maximum pressure at lowest hydrant should be checked (pressure-reducing orifice if excessive).'] };
      }
    },
    /* ================= HVAC ================= */
    {
      id: 'thumb', group: 'HVAC', title: 'Cooling load – thumb rule (TR)', refs: 'NBC 2016 Part 8 Sec 3, ISHRAE practice',
      desc: 'Quick TR estimate from floor area and application, with unit-count options.',
      inputs: [
        { k: 'a', l: 'Conditioned floor area', u: 'm²', d: 100 },
        { k: 'app', l: 'Application', t: 'sel', d: '180', o: [['200', 'Residence / bedroom (≈200 ft²/TR)'], ['180', 'General office (≈180)'], ['150', 'Shop / retail / hospital ward (≈150)'], ['120', 'Laboratory / crowded office (≈120)'], ['100', 'Conference room / restaurant (≈100)'], ['80', 'Operation theatre / ICU / auditorium (≈80)'], ['50', 'Server / equipment room (≈50)']] },
        { k: 'div', l: 'Diversity / usage factor', u: '%', d: 100 }
      ],
      calc(v) {
        const ft2 = v.a * 10.764, tr = (ft2 / v.app) * (v.div / 100);
        const opts = [1, 1.5, 2, 3, 5, 8, 10].map((u) => [u + ' TR', Math.ceil(tr / u - 1e-9), 'nos']);
        return { rows: [['Area', fx(ft2, 0), 'ft²'], ['Estimated load', fx(tr), 'TR', 1], ['', fx(tr * 3.517), 'kW'], ['', fx(tr * 12000, 0), 'BTU/h'], ['Supply air (≈400 cfm/TR)', fx(tr * 400, 0), 'cfm'], ...opts.map((o) => ['Units of ' + o[0], o[1], 'nos'])],
          notes: ['Rule-of-thumb only – good for budgetary estimates. Use the component-load tool (or a heat-load software) for design.'] };
      }
    },
    {
      id: 'load', group: 'HVAC', title: 'Cooling load – component method (simplified)', refs: 'NBC 2016 Part 8 Sec 3, ISHRAE / ASHRAE fundamentals',
      desc: 'Envelope, glass, people, lights, equipment, fresh-air → TR and supply air quantity.',
      inputs: [
        { k: 'a', l: 'Floor area', u: 'm²', d: 100 }, { k: 'wa', l: 'Exposed wall area (opaque)', u: 'm²', d: 60 }, { k: 'uw', l: 'U-value wall', u: 'W/m²K', d: 1.8 }, { k: 'tw', l: 'Equivalent temp. difference – wall', u: 'K', d: 12 },
        { k: 'ra', l: 'Exposed roof area', u: 'm²', d: 0 }, { k: 'ur', l: 'U-value roof', u: 'W/m²K', d: 1.0 }, { k: 'tr', l: 'Equivalent temp. difference – roof', u: 'K', d: 22 },
        { k: 'ga', l: 'Glass area', u: 'm²', d: 10 }, { k: 'ug', l: 'U-value glass', u: 'W/m²K', d: 5.8 }, { k: 'gs', l: 'Solar gain through glass (incl. shading)', u: 'W/m²', d: 150 },
        { k: 'dt', l: 'Outdoor – indoor design temperature', u: 'K', d: 11 }, { k: 'dw', l: 'Outdoor – indoor humidity ratio difference', u: 'g/kg', d: 6 },
        { k: 'np', l: 'Occupants', u: 'nos', d: 10 }, { k: 'ps', l: 'Sensible heat / person', u: 'W', d: 75 }, { k: 'pl', l: 'Latent heat / person', u: 'W', d: 55 },
        { k: 'lw', l: 'Lighting load', u: 'W/m²', d: 12 }, { k: 'eq', l: 'Equipment load', u: 'W', d: 2000 },
        { k: 'fp', l: 'Fresh air per person', u: 'L/s', d: 5 }, { k: 'fa', l: 'Fresh air per m²', u: 'L/s·m²', d: 0.3, h: 'Take from NBC 2016 Part 8 / ISHRAE / project specification.' },
        { k: 'duct', l: 'Fan & duct heat gain', u: '% of RSH', d: 5 }, { k: 'saf', l: 'Safety factor', u: '%', d: 10 }, { k: 'dts', l: 'Supply-air temperature difference', u: 'K', d: 10 }
      ],
      calc(v) {
        const wall = v.uw * v.wa * v.tw, roof = v.ur * v.ra * v.tr, gc = v.ug * v.ga * v.dt, gsol = v.ga * v.gs;
        const ppl = v.np * v.ps, lt = v.lw * v.a, eq = v.eq;
        const pre = wall + roof + gc + gsol + ppl + lt + eq, ducts = (pre * v.duct) / 100, rsh = pre + ducts, rlh = v.np * v.pl;
        const qoa = (v.np * v.fp + v.a * v.fa) / 1000, oash = 1200 * qoa * v.dt, oalh = 3000 * qoa * v.dw;
        const gth = (rsh + rlh + oash + oalh) * (1 + v.saf / 100), tr = gth / 3516.85;
        const qs = rsh / (1200 * v.dts);
        return { rows: [['Walls', fx(wall, 0), 'W'], ['Roof', fx(roof, 0), 'W'], ['Glass – conduction', fx(gc, 0), 'W'], ['Glass – solar', fx(gsol, 0), 'W'], ['People – sensible', fx(ppl, 0), 'W'], ['Lighting', fx(lt, 0), 'W'], ['Equipment', fx(eq, 0), 'W'], ['Fan / duct gain', fx(ducts, 0), 'W'],
          ['Room sensible heat (RSH)', fx(rsh, 0), 'W', 1], ['Room latent heat (RLH)', fx(rlh, 0), 'W'], ['Fresh air', fx(qoa * 2118.88, 0), 'cfm'], ['Fresh-air sensible', fx(oash, 0), 'W'], ['Fresh-air latent', fx(oalh, 0), 'W'],
          ['Grand total heat (with safety)', fx(gth / 1000), 'kW', 1], ['Cooling capacity', fx(tr), 'TR', 1], ['Area per TR', fx((v.a * 10.764) / tr, 0), 'ft²/TR'], ['Supply air', fx(qs * 2118.88, 0), 'cfm'], ['Supply air', fx(qs * 3600, 0), 'm³/h']],
        notes: ['Sensible FA = 1200·Q(m³/s)·ΔT;  latent FA = 3000·Q(m³/s)·Δw(g/kg).', 'Simplified; for hospital / OT / critical areas use full heat-load software and applicable ventilation (ACH) norms.'] };
      }
    },
    {
      id: 'vrf', group: 'HVAC', title: 'VRV / VRF outdoor unit selection', refs: 'Manufacturer capacity tables, NBC 2016 Part 8 Sec 3',
      desc: 'Corrected outdoor capacity and combination ratio from connected indoor load.',
      inputs: [
        { k: 'ind', l: 'Sum of nominal indoor-unit capacities', u: 'kW', d: 60 }, { k: 'div', l: 'Simultaneous use of indoor units', u: '%', d: 80 },
        { k: 'ct', l: 'Capacity factor at design outdoor temperature', u: '–', d: 0.93, h: 'From manufacturer data for the design ambient & indoor WB.' },
        { k: 'cp', l: 'Capacity factor for piping length / level difference', u: '–', d: 0.95, h: 'From manufacturer chart for equivalent pipe length.' },
        { k: 'kwhp', l: 'Nominal cooling per HP', u: 'kW/HP', d: 2.8 }, { k: 'len', l: 'Total additional liquid-line length', u: 'm', d: 100 }, { k: 'chg', l: 'Additional refrigerant charge', u: 'kg/m', d: 0.05, h: 'Take from IOM for the liquid-line size.' }
      ],
      calc(v) {
        const peak = (v.ind * v.div) / 100, nom = peak / (v.ct * v.cp), hp = nom / v.kwhp;
        const sel = up(hp, [4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 44, 48, 52, 56, 60]);
        const selKw = sel ? sel * v.kwhp : 0, cr = selKw ? (v.ind / selKw) * 100 : 0;
        const out = { rows: [['Peak simultaneous load', fx(peak), 'kW'], ['Required nominal outdoor capacity', fx(nom), 'kW', 1], ['', fx(hp, 1), 'HP'], ['Selected outdoor HP (module total)', sel || 'above 60 HP – multiple systems', 'HP', 1], ['Combination ratio (indoor / outdoor)', fx(cr, 0), '%'], ['Additional refrigerant charge', fx(v.len * v.chg, 1), 'kg']], notes: ['Acceptable combination ratio is usually 50–130 %; confirm with the make selected. Multi-module systems must be matched to the manufacturer’s module combinations.', 'Check max. pipe length, level difference and branch limits in the manufacturer’s design manual.'], warn: [] };
        if (selKw && (cr < 50 || cr > 130)) out.warn.push('Combination ratio outside 50–130 % – revise selection.');
        return out;
      }
    },
    {
      id: 'duct', group: 'HVAC', title: 'Duct sizing (velocity method)', refs: 'IS 655 (metal air ducts), NBC 2016 Part 8 Sec 3, SMACNA',
      desc: 'Rectangular / round duct size, equivalent diameter and friction estimate.',
      inputs: [
        { k: 'q', l: 'Airflow', u: 'value', d: 1000 }, { k: 'qu', l: 'Airflow unit', t: 'sel', d: 'cfm', o: [['cfm', 'CFM'], ['cmh', 'm³/h'], ['ls', 'L/s']] },
        { k: 'v', l: 'Design velocity', u: 'm/s', d: 5, h: 'Typical: main 6–9, branch 3–5, final 2–3 m/s (noise-sensitive areas lower).' }, { k: 'ar', l: 'Aspect ratio (width/height) max', u: '–', d: 2 }
      ],
      calc(v) {
        const qm = v.qu === 'cfm' ? v.q / 2118.88 : v.qu === 'cmh' ? v.q / 3600 : v.q / 1000;
        if (qm <= 0 || v.v <= 0) return { warn: ['Enter airflow and velocity'] };
        const A = qm / v.v, dr = Math.sqrt((4 * A) / Math.PI) * 1000;
        let hh = Math.ceil((Math.sqrt(A / v.ar) * 1000) / 50) * 50, ww = Math.ceil(A * 1e6 / hh / 50) * 50;
        if (hh < 100) hh = 100;
        const act = qm / ((ww * hh) / 1e6), de = (1.3 * Math.pow(ww * hh, 0.625)) / Math.pow(ww + hh, 0.25), dp = (0.02 / (de / 1000)) * 0.6 * act * act;
        const side = Math.max(ww, hh), g = side <= 750 ? '0.63 mm (24 G)' : side <= 1000 ? '0.80 mm (22 G)' : side <= 1500 ? '1.00 mm (20 G)' : side <= 2250 ? '1.25 mm (18 G)' : '1.6 mm or stiffened';
        return { rows: [['Free area required', fx(A, 3), 'm²'], ['Round duct diameter', fx(dr, 0), 'mm'], ['Rectangular duct', ww + ' × ' + hh, 'mm', 1], ['Actual velocity', fx(act), 'm/s'], ['Equivalent diameter', fx(de, 0), 'mm'], ['Friction (approx.)', fx(dp, 2), 'Pa/m'], ['Indicative sheet thickness', g, '']],
          notes: ['Sheet gauge by longer side is indicative (IS 655 / SMACNA practice) – follow the tender specification table.', 'Friction uses f = 0.02; use a duct calculator / chart for final balancing.'] };
      }
    },
    /* ================= ELECTRICAL (mechanical services) ================= */
    {
      id: 'cable', group: 'Electrical for mechanical services', title: 'Cable sizing – current & voltage drop', refs: 'IS 732, IS 1554 (PVC), IS 7098 (XLPE), IS 3961 (ratings)',
      desc: 'Full-load current, derated rating needed, voltage-drop check for each standard size, short-circuit minimum size.',
      inputs: [
        { k: 'kw', l: 'Motor / load power', u: 'kW', d: 30 }, { k: 'V', l: 'Line voltage', u: 'V', d: 415 }, { k: 'ph', l: 'Phases', t: 'sel', d: '3', o: [['3', 'Three-phase'], ['1', 'Single-phase']] },
        { k: 'pf', l: 'Power factor', u: '', d: 0.85 }, { k: 'eff', l: 'Efficiency', u: '%', d: 92 }, { k: 'len', l: 'Cable length (one way)', u: 'm', d: 80 },
        { k: 'mat', l: 'Conductor', t: 'sel', d: 'cu', o: [['cu', 'Copper'], ['al', 'Aluminium']] }, { k: 'vd', l: 'Allowable voltage drop', u: '%', d: 3, h: 'As per specification / IS 732 and utility rules.' },
        { k: 'mf', l: 'Design margin on current', u: '×', d: 1.1 }, { k: 'der', l: 'Combined derating (temp. × grouping × laying)', u: '', d: 0.8 },
        { k: 'isc', l: 'Prospective fault current (0 = skip)', u: 'kA', d: 0 }, { k: 'ts', l: 'Protective device clearing time', u: 's', d: 1 }
      ],
      calc(v) {
        const I = v.ph === '3' ? (v.kw * 1000) / (Math.sqrt(3) * v.V * v.pf * (v.eff / 100)) : (v.kw * 1000) / (v.V * v.pf * (v.eff / 100));
        const Id = I * v.mf, Ireq = Id / v.der, rho = v.mat === 'cu' ? 0.01724 : 0.0287, k = v.ph === '3' ? Math.sqrt(3) : 2, sinp = Math.sqrt(1 - v.pf * v.pf);
        const sizes = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300, 400];
        let min = null; const rows = [];
        for (const A of sizes) {
          const R = (rho * 1.25) / A, X = 0.00008, dV = k * I * (R * v.pf + X * sinp) * v.len, pc = (dV / v.V) * 100 * (v.ph === '3' ? 1 : 1), ok = pc <= v.vd;
          if (ok && !min) min = A;
          rows.push([A, fx(R * 1000, 3), fx(dV, 1), fx(pc, 2), ok ? 'OK' : 'Exceeds']);
        }
        const out = { rows: [['Full-load current', fx(I, 1), 'A', 1], ['Design current (with margin)', fx(Id, 1), 'A'], ['Tabulated rating required (after derating)', fx(Ireq, 1), 'A', 1], ['Minimum size by voltage drop', min ? min + ' mm²' : 'larger than 400 mm² – use parallel runs', '', 1]],
          tables: [{ title: 'Voltage drop by size (conductor at ~75–90 °C; reactance 0.08 mΩ/m)', head: ['mm²', 'R mΩ/m', 'ΔV (V)', 'ΔV %', 'Status'], rows }], notes: ['Choose a size that satisfies BOTH: tabulated current rating ≥ the required value (from IS 3961 / manufacturer’s cable chart) AND voltage drop within limit.', 'Check motor starting voltage drop separately.'], warn: [] };
        if (v.isc > 0) { const kk = v.mat === 'cu' ? 143 : 94; const am = (v.isc * 1000 * Math.sqrt(v.ts)) / kk; out.rows.push(['Min. size for short-circuit withstand (XLPE)', fx(am, 1), 'mm²', 1]); out.notes.push('Short-circuit: A ≥ I·√t / k with k = 143 (Cu XLPE) / 94 (Al XLPE) per IEC 60364-5-54 / IS practice.'); }
        return out;
      }
    },
    /* ================= LIFTS ================= */
    {
      id: 'lift', group: 'Lifts', title: 'Lift – motor power & traffic (handling capacity)', refs: 'IS 14665 (electric traction lifts), NBC 2016 Part 8 Sec 5',
      desc: 'Persons for rated load, motor kW, round-trip time, 5-minute handling capacity and number of lifts.',
      inputs: [
        { k: 'Q', l: 'Rated load', u: 'kg', d: 884 }, { k: 'kgp', l: 'Mass per passenger', u: 'kg', d: 75, h: 'Use the value required by IS 14665 / tender (commonly 68–75 kg).' }, { k: 'v', l: 'Rated speed', u: 'm/s', d: 1.0 },
        { k: 'cw', l: 'Counterweight balance', u: 'fraction', d: 0.45 }, { k: 'eta', l: 'Overall drive efficiency', u: 'fraction', d: 0.7, h: 'Geared ≈ 0.6–0.7; gearless ≈ 0.8–0.85.' },
        { k: 'N', l: 'Floors served above main landing', u: 'nos', d: 7 }, { k: 'fh', l: 'Floor-to-floor height', u: 'm', d: 3.2 }, { k: 'pop', l: 'Population served', u: 'persons', d: 300 },
        { k: 'ts', l: 'Time per stop (door + levelling)', u: 's', d: 10 }, { k: 'tp', l: 'Transfer time per passenger (in or out)', u: 's', d: 1.2 }, { k: 'tgt', l: 'Target 5-min handling capacity', u: '% of population', d: 12 }
      ],
      calc(v) {
        const per = Math.floor(v.Q / v.kgp), P = 0.8 * per, p = (1 - v.cw) * v.Q * v.v / (102 * v.eta), motor = up(p, MOTORS);
        const S2 = v.N * (1 - Math.pow((v.N - 1) / v.N, P)), H = v.N * v.fh;
        const rtt = (2 * H) / v.v + (S2 + 1) * v.ts + 2 * P * v.tp, hc = (300 * P) / rtt, hcp = (hc / v.pop) * 100, need = Math.ceil((v.tgt / 100) * v.pop / hc - 1e-9);
        return { rows: [['Persons (rated load / mass per person)', per, 'persons', 1], ['Motor power required', fx(p), 'kW'], ['Standard motor', motor ? motor + ' kW' : '>315 kW', '', 1], ['Probable stops', fx(S2, 1), ''], ['Round-trip time', fx(rtt, 0), 's'], ['5-min handling capacity (one lift)', fx(hc, 1), 'persons'], ['Handling capacity', fx(hcp, 1), '% of population'], ['Lifts required for target', need, 'nos', 1]],
          notes: ['Motor: P = (1 − balance)·Q·v / (102·η). RTT uses the standard probable-stop formula with 80 % car loading.', 'Hospital / bed lifts: use dedicated traffic analysis. Lift selection must also meet IS 14665 car-size, safety and rescue provisions.'] };
      }
    },
    /* ================= UTILITIES ================= */
    {
      id: 'conv', group: 'Utilities', title: 'Unit converter (HVAC / fluid)', refs: '–',
      desc: 'TR ↔ kW ↔ BTU/h; lpm ↔ m³/h ↔ cfm; bar ↔ kg/cm² ↔ psi ↔ m head.',
      inputs: [
        { k: 'cat', l: 'Quantity', t: 'sel', d: 'cool', o: [['cool', 'Cooling capacity'], ['flow', 'Flow'], ['pres', 'Pressure / head']] },
        { k: 'x', l: 'Value', u: '', d: 1 },
        { k: 'u', l: 'Unit of value', t: 'sel', d: 'TR', o: ['TR', 'kW', 'BTU/h', 'kcal/h', 'lpm', 'm³/h', 'L/s', 'US gpm', 'cfm', 'bar', 'kg/cm²', 'psi', 'kPa', 'm head'], h: 'Choose a unit that belongs to the selected quantity.' }
      ],
      calc(v) {
        const T = {
          cool: { TR: 3.51685, kW: 1, 'BTU/h': 0.00029307, 'kcal/h': 0.001163 },
          flow: { lpm: 1, 'm³/h': 16.6667, 'L/s': 60, 'US gpm': 3.78541, cfm: 28.3168 },
          pres: { bar: 1, 'kg/cm²': 0.980665, psi: 0.0689476, kPa: 0.01, 'm head': 0.0980665 }
        }[v.cat];
        if (!(v.u in T)) return { warn: ['The unit "' + v.u + '" does not belong to the selected quantity.'] };
        const base = v.x * T[v.u];
        return { rows: Object.entries(T).map(([u, f]) => [u, fx(base / f, 4), '', u === v.u ? 1 : 0]) };
      }
    }
  ];

  /* ---------------- UI ---------------- */
  function parse(tool, vals) {
    const v = {};
    tool.inputs.forEach((i) => { const x = vals[i.k] ?? i.d; v[i.k] = i.t === 'sel' ? String(x) : JE.num(x); });
    return v;
  }
  function openTool(el, tool, rec) {
    JE.editor(el, {
      type: 'design', draftKey: 'design-' + tool.id, title: tool.title, sub: 'Reference: ' + tool.refs,
      back: () => JE.go('design'),
      defaults: () => ({ tool: tool.id, v: Object.fromEntries(tool.inputs.map((i) => [i.k, i.d])) }),
      autoTitle: () => 'Calc – ' + tool.title,
      form(box, s, update) {
        const resBox = h('div');
        const show = () => { let r; try { r = tool.calc(parse(tool, s.v)); } catch (e) { r = { warn: ['Calculation error: ' + e.message] }; } resBox.replaceChildren(JE.ui.results(r)); };
        const upd = () => { show(); update(); };
        box.append(h('div', { class: 'card' }, h('p', { class: 'sub', style: { marginTop: 0 } }, tool.desc),
          tool.inputs.map((i) => {
            const label = i.l + (i.u ? ' (' + i.u + ')' : '');
            const ctrl = i.t === 'sel' ? JE.ui.select(i.o, s.v[i.k] ?? i.d, (val) => { s.v[i.k] = val; upd(); })
              : h('input', { type: 'number', step: 'any', value: s.v[i.k] ?? i.d, oninput: (e) => { s.v[i.k] = e.target.value; upd(); } });
            return JE.ui.field(label, ctrl, i.h);
          })), resBox,
          h('div', { class: 'msg' }, 'Preliminary design aid. Verify against the latest IS / NBC edition, tender specification and manufacturer data before adopting.'));
        show();
      },
      doc(s) {
        const r = (() => { try { return tool.calc(parse(tool, s.v)); } catch (e) { return { rows: [], warn: [e.message] }; } })();
        const b = [...JE.officeHeader(), { t: 'sp', n: 0.5 }, { t: 'h', text: 'DESIGN CALCULATION SHEET', size: 13, underline: true }, { t: 'h', text: tool.title, size: 12 }, { t: 'p', text: 'Reference: ' + tool.refs, italic: true, align: 'center' }];
        b.push({ t: 'table', head: ['Design input', 'Value', 'Unit'], widths: [60, 20, 20], align: ['l', 'r', 'l'], rows: tool.inputs.map((i) => {
          const val = s.v[i.k] ?? i.d, lab = i.t === 'sel' ? (i.o.map((o) => (Array.isArray(o) ? o : [o, o])).find((o) => String(o[0]) === String(val)) || [0, val])[1] : String(val);
          return [i.l, lab, i.u || ''];
        }) });
        if (r.rows && r.rows.length) b.push({ t: 'table', head: ['Result', 'Value', 'Unit'], widths: [60, 20, 20], align: ['l', 'r', 'l'], rows: r.rows.map((x) => [x[0], String(x[1]), x[2] || '']) });
        (r.tables || []).forEach((t) => { b.push({ t: 'p', text: t.title, bold: true, after: 0.5 }); b.push({ t: 'table', head: t.head, rows: t.rows.map((x) => x.map(String)), align: t.head.map((_, i) => (i ? 'r' : 'c')) }); });
        (r.warn || []).forEach((w) => b.push({ t: 'p', text: 'Warning: ' + w, bold: true }));
        (r.notes || []).forEach((w) => b.push({ t: 'p', text: 'Note: ' + w, size: 9.5, after: 0.5 }));
        b.push({ t: 'p', text: 'Preliminary design aid – to be verified against the latest edition of the cited IS / NBC clauses, the specification and manufacturer’s data.', italic: true, size: 9.5 });
        b.push({ t: 'sig', names: JE.signNames(3) });
        return { blocks: b };
      }
    }, rec);
  }

  JE.registerDesignTool = (t) => TOOLS.push(t);   // hook for future tools / plug-ins
  JE.register({
    id: 'design', title: 'Design Tools (IS)', icon: '🧮', group: 'Design',
    desc: 'Pipe, pump, sprinkler, hydrant, HVAC load, VRF, duct, cable, lift calculators with IS / NBC references.',
    render(el, rec) {
      if (rec && rec.data && rec.data.tool) { const t = TOOLS.find((x) => x.id === rec.data.tool); if (t) return openTool(el, t, rec); }
      const picked = JE.store.json('je.lasttool', null);
      el.append(h('h1', null, 'Design Tools'), h('p', { class: 'sub' }, 'Calculators based on Indian Standards / NBC 2016 practice. Every calculation can be saved, exported to Word / PDF as a calculation sheet.'));
      [...new Set(TOOLS.map((t) => t.group))].forEach((g) => {
        el.append(h('h2', null, g), h('div', { class: 'cards' }, TOOLS.filter((t) => t.group === g).map((t) =>
          h('div', { class: 'card', onclick: () => { JE.store.setJson('je.lasttool', t.id); openTool(el, t, null); } }, h('b', null, t.title), h('span', null, t.desc), h('div', null, h('span', { class: 'tag' }, t.refs.split(',')[0]))))));
      });
    }
  });
  JE._designTools = TOOLS; // exposed for tests / extensions
})();
