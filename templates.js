/* templates.js – starter item lists & terms for the Estimate module.
   DATA ONLY: add or edit categories here. Quantities and rates are deliberately left blank –
   fill them from the current SOR / GeM / market rates. "___" marks values to be filled in. */
(function () {
  const JE = window.JE;
  const GST = 'GST @ 18% (or as applicable) is extra / included as shown in the abstract.';
  JE.templates = {
    hvac: {
      label: 'HVAC – Split / Package / Chilled-water',
      items: [
        ['Supply, installation, testing and commissioning of ___ TR inverter split air conditioner (BEE 5 star) comprising indoor and outdoor units, 3 m copper piping, drain pipe, power wiring and stand/bracket complete', 'Each'],
        ['Supply, installation, testing and commissioning of ___ TR ducted / package type air conditioner with controls complete', 'Each'],
        ['Supply and laying of additional refrigerant copper piping (ACR grade) with closed-cell elastomeric nitrile rubber insulation, complete', 'Rm'],
        ['Supply and laying of PVC drain piping with insulation', 'Rm'],
        ['Supply and fixing of GI sheet-metal ducting (as per IS 655) with thermal insulation, hangers and supports, complete', 'Sqm'],
        ['Supply and fixing of supply air diffusers / return air grilles with volume control damper', 'Each'],
        ['Supply and laying of power cable, MCB / isolator for the unit', 'Lot'],
        ['Dismantling of old unit and shifting to store', 'Each'],
        ['Testing, balancing and commissioning', 'Job']
      ],
      terms: ['Work shall be executed as per relevant IS codes, NBC 2016 Part 8 and manufacturer’s recommendations.', 'Warranty / guarantee as per manufacturer and contract terms.', GST]
    },
    vrf: {
      label: 'VRV / VRF System',
      items: [
        ['Supply, installation, testing and commissioning of VRV / VRF outdoor unit of ___ HP (heat-pump / cooling-only) complete with base frame and anti-vibration mounts', 'Each'],
        ['Supply, installation, testing and commissioning of VRV / VRF indoor unit – ___ type (cassette / ducted / wall-mounted) of ___ kW capacity with drain pump', 'Each'],
        ['Supply and installation of refrigerant branch joints (Y-branch / header) and refnet kits', 'Set'],
        ['Supply and laying of refrigerant copper piping (ACR / brazed) of sizes as per manufacturer chart with elastomeric nitrile rubber insulation', 'Rm'],
        ['Supply and installation of drain piping (PVC / CPVC) with insulation', 'Rm'],
        ['Supply and installation of wired remote controller / centralised controller with interface and communication cabling', 'Each'],
        ['Supply and laying of power and control cables with MCB / isolator', 'Lot'],
        ['Refrigerant charging, nitrogen pressure test, vacuum drying and gas top-up (additional charge as per piping length)', 'Kg'],
        ['Civil works: cutting / making good, supports and hangers', 'Lot'],
        ['Testing, commissioning and handing over with training', 'Job']
      ],
      terms: ['Equipment to be of reputed make with BEE / IS compliance as per tender specification.', 'Piping pressure test with nitrogen and vacuum test shall be witnessed and recorded.', GST]
    },
    lift: {
      label: 'Lifts / Elevators',
      items: [
        ['Supply, installation, testing and commissioning of ___ passenger / hospital (bed) lift, ___ persons (___ kg), ___ m/s, ___ stops, machine-room-less / with machine room, as per IS 14665, complete with VVVF drive', 'Each'],
        ['Modernisation: supply and fixing of microprocessor based controller with VVVF drive', 'Each'],
        ['Supply and fixing of automatic door operator (car door / landing door) complete', 'Set'],
        ['Supply and fixing of traction steel wire ropes of required diameter (set)', 'Set'],
        ['Supply and fixing of guide shoes / rollers / buffers', 'Set'],
        ['Supply and fixing of car operating panel / landing push-button fixtures', 'Set'],
        ['Supply and fixing of emergency rescue device (ARD) / battery back-up', 'Each'],
        ['Repair / overhauling of traction machine, bearing replacement and re-commissioning', 'Job'],
        ['Statutory inspection, load test and licence of lift as per State Lift Act / Rules', 'Each']
      ],
      terms: ['Lift to conform to IS 14665 and NBC 2016 Part 4 / Part 8 (Sec 5) provisions.', 'Inspection and licence from the competent authority is the contractor’s responsibility.', GST]
    },
    sprinkler: {
      label: 'Fire Fighting – Sprinkler system',
      items: [
        ['Supply, installation, testing and commissioning of electric motor driven main sprinkler pump set ___ lpm at ___ m head with starter panel', 'Each'],
        ['Supply, installation, testing and commissioning of diesel engine driven standby pump set ___ lpm at ___ m head with control panel and fuel tank', 'Each'],
        ['Supply, installation, testing and commissioning of jockey pump set ___ lpm at ___ m head', 'Each'],
        ['Supply and installation of MS “C” class / heavy class pipes (IS 1239 / IS 3589) with fittings, painting and supports for sprinkler mains', 'Rm'],
        ['Supply and installation of quartz-bulb sprinklers (K=80, 68°C), pendent / upright, with escutcheon', 'Each'],
        ['Supply and fixing of alarm valve / wet riser assembly with pressure switch and water-motor gong', 'Set'],
        ['Supply and fixing of butterfly / gate valves with tamper switch', 'Each'],
        ['Supply and fixing of flow switches', 'Each'],
        ['Supply and fixing of test & drain valve assembly', 'Set'],
        ['Supply and fixing of fire brigade inlet connection (4-way) with NRV', 'Each'],
        ['Hydraulic pressure testing and commissioning with test certificate', 'Job']
      ],
      terms: ['Design, installation and testing as per IS 15105 and NBC 2016 Part 4; approval of the Fire Service Authority to be obtained where required.', 'All materials shall be ISI marked / UL-FM approved as per specification.', GST]
    },
    hydrant: {
      label: 'Fire Fighting – Hydrant / Hose-reel system',
      items: [
        ['Supply, installation, testing and commissioning of electric motor driven hydrant pump set ___ lpm at ___ m head with starter panel', 'Each'],
        ['Supply, installation, testing and commissioning of diesel engine driven standby pump set ___ lpm at ___ m head', 'Each'],
        ['Supply, installation, testing and commissioning of jockey pump set', 'Each'],
        ['Supply and laying of MS pipes (IS 1239 / IS 3589) with fittings, painting (fire red), supports – for wet riser / yard hydrant', 'Rm'],
        ['Supply and fixing of internal landing valve (IS 5290, double-headed / single) 63 mm', 'Each'],
        ['Supply and fixing of RRL hose pipe 63 mm x 15 m (IS 636 Type A) with gunmetal couplings', 'Each'],
        ['Supply and fixing of short branch pipe with nozzle (IS 903)', 'Each'],
        ['Supply and fixing of hose reel drum with 20 mm / 25 mm hose 36 m (IS 884)', 'Each'],
        ['Supply and fixing of external yard hydrant (post type) with hose box', 'Each'],
        ['Supply and fixing of portable fire extinguishers (IS 15683) – ABC / CO2 / water-mist', 'Each'],
        ['Supply and fixing of sluice / NRV / strainer valves', 'Each'],
        ['Hydraulic testing and commissioning', 'Job']
      ],
      terms: ['Design and installation as per IS 3844 and NBC 2016 Part 4.', 'Hydrant flow and residual pressure test shall be demonstrated at the topmost / remotest landing valve.', GST]
    },
    newsys: {
      label: 'New mechanical system (general)',
      items: [
        ['Supply, installation, testing and commissioning of ___ complete as per specification', 'Each'],
        ['Supply and laying of associated piping / ducting / cabling', 'Lot'],
        ['Civil and structural works (foundation, supports, cutting and making good)', 'Lot'],
        ['Electrical connection, control panel and earthing', 'Lot'],
        ['Testing, commissioning and training of operating staff', 'Job']
      ],
      terms: ['Work to be executed as per specification, relevant IS codes and drawings.', GST]
    },
    repair: {
      label: 'Repair / Replacement of parts',
      items: [
        ['Dismantling, repair / overhauling of ___ including labour and consumables', 'Job'],
        ['Supply and replacement of ___ (spare part, make / model: ___)', 'Each'],
        ['Supply and replacement of bearings / seals / belts / gaskets', 'Set'],
        ['Cleaning, lubrication, testing and re-commissioning', 'Job'],
        ['Carriage / transportation of equipment to workshop and back', 'Lot']
      ],
      terms: ['Old / replaced parts shall be returned to stores by the firm.', 'Repair guarantee of ___ months from date of commissioning.', GST]
    },
    maint: {
      label: 'Maintenance (routine / breakdown)',
      items: [
        ['Routine preventive maintenance of ___ (monthly / quarterly) including labour, cleaning and lubrication', 'Visit'],
        ['Breakdown attendance and rectification including labour', 'Call'],
        ['Cleaning of filters / coils / strainers', 'Each'],
        ['Consumables (oil, grease, gas, filters, belts)', 'Lot'],
        ['Mobilisation of skilled technician(s)', 'Man-day']
      ],
      terms: ['Response time for breakdown calls: ___ hours.', GST]
    },
    amc: {
      label: 'AMC – Annual Maintenance Contract (labour only)',
      items: [
        ['AMC of ___ (make / model / capacity: ___) for one year – ___ preventive visits and unlimited breakdown calls (labour only; spares extra)', 'Unit / Year'],
        ['AMC of split / window air conditioners (labour + gas top-up up to ___ )', 'Unit / Year'],
        ['AMC of fire fighting pumps and panels, quarterly testing and run-trial', 'Set / Year'],
        ['AMC of lifts – monthly maintenance, lubrication, adjustment, inspection assistance', 'Lift / Year']
      ],
      terms: ['Period of contract: ___ months from ___ to ___.', 'Spares and consumables are not included and shall be supplied at additional cost against approved rates.', 'Penalty / downtime clause as per contract.', GST]
    },
    cmc: {
      label: 'CMC – Comprehensive Maintenance Contract (labour + spares)',
      items: [
        ['CMC of ___ (make / model / capacity: ___) for one year including all spares, consumables, labour and breakdown calls', 'Unit / Year'],
        ['CMC of VRV / VRF system including refrigerant top-up, PCB / compressor replacement (as per terms)', 'System / Year'],
        ['CMC of lifts including replacement of wear-and-tear parts such as ropes, shoes, door rollers', 'Lift / Year'],
        ['CMC of chiller / AHU / FCU including spares', 'TR / Year']
      ],
      terms: ['Period of contract: ___ months from ___ to ___.', 'All spares including major parts shall be replaced free of cost; exclusions: damage due to fire, flood, vandalism, mishandling.', 'Uptime guarantee ___ % ; penalty as per contract.', GST]
    }
  };
  // quick-add charges for estimates (user can add any custom charge as well)
  JE.chargePresets = [['GST', 18], ['Labour cess', 1], ['Contingencies', 3], ['Departmental / supervision charges', 5], ['Carriage / transportation', 2]];
})();
