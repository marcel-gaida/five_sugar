/**
 * KitchenKeeper: baking adjustments for high altitudes.
 */

// DATA_SOURCE: King Arthur Baking — High-Altitude Baking
// URL: https://www.kingarthurbaking.com/learn/resources/high-altitude-baking
// DATA_VERSION: June 2026
// Additional references cited by KA:
//   - Colorado State University Extension
//   - New Mexico State University Extension
var GENERAL_ADJUSTMENTS = [
  {
    what: "Oven Temperature",
    how: {
      all: "Increase 15°F (8°C) to 25°F (14°C)",
      note: "Use the lower increase (15°F) for chocolate or delicate cakes."
    },
    why: "Higher temperature sets structure before baked goods over-expand and dry out."
  },
  {
    what: "Baking Time",
    how: { all: "Decrease by 5 to 8 minutes per 30 minutes of baking time." },
    why: "Higher temperatures mean products are done sooner."
  },
  {
    what: "Sugar",
    how: { all: "Decrease by 1 tablespoon per cup of sugar called for." },
    why: "Increased evaporation concentrates sugar, weakening structure. Less sugar supports better structure."
  },
  {
    what: "Liquid",
    how: {
      "3000-5000": "Increase by 1 to 2 tablespoons.",
      "5000-6500": "Increase by 1 to 2 tablespoons, plus 1½ tsp per additional 1,000 ft (304 m) above 3,000 ft (914 m).",
      "6500-8000": "Increase by 1 to 2 tablespoons, plus 1½ tsp per additional 1,000 ft (304 m) above 3,000 ft (914 m).",
      note: "Extra eggs can count toward this liquid increase depending on the recipe."
    },
    why: "Extra liquid prevents products from drying out at higher evaporation rates."
  },
  {
    what: "Flour",
    how: {
      "3000-5000": "At 3,500 ft (1,066 m): add 1 extra tablespoon per recipe.",
      "5000-6500": "Add 1 extra tablespoon per recipe plus 1 more for each additional 1,500 ft (457 m).",
      "6500-8000": "Add 1 extra tablespoon per recipe plus 1 more for each additional 1,500 ft (457 m) (up to ~2 extra tablespoons).",
      note: "A flour with higher protein content may also yield better results in some recipes."
    },
    why: "Additional flour strengthens the structure of baked goods."
  },
  {
    what: "Leaveners (Baking Powder / Baking Soda)",
    how: { all: "Decrease — see leavener chart below." },
    why: "Baked goods rise more quickly at altitude; less leavener is needed."
  }
];

var LEAVENER_CHART = [
  { original: "1 tsp",       "3000-5000": "7/8 tsp",     "5000-6500": "1/2 tsp",     "6500-8000": "1/4 tsp"  },
  { original: "1½ tsp",      "3000-5000": "1¼ tsp",      "5000-6500": "3/4 tsp",     "6500-8000": "1/2 tsp"  },
  { original: "2 tsp",       "3000-5000": "1½ tsp",      "5000-6500": "1 tsp",       "6500-8000": "3/4 tsp"  },
  { original: "2½ tsp",      "3000-5000": "1¾ tsp",      "5000-6500": "1¼ tsp",      "6500-8000": "1 tsp"    },
  { original: "3 tsp",       "3000-5000": "2 tsp",       "5000-6500": "1¼ tsp",      "6500-8000": "1 tsp"    },
  { original: "3½ tsp",      "3000-5000": "2½ tsp",      "5000-6500": "1½ tsp",      "6500-8000": "1 tsp"    },
  { original: "4 tsp",       "3000-5000": "2½ tsp",      "5000-6500": "1½ tsp",      "6500-8000": "1 tsp"    },
];

var COOKIE_ADJUSTMENTS = [
  { what: "Oven Temperature",   how: "Increase 15°F (8°C) to 25°F (14°C).", why: "Sets cookie structure before they spread too much." },
  { what: "Baking Time",        how: "Decrease by 1 to 2 minutes per 10 minutes of baking time.", why: "Higher temp means cookies are done sooner." },
  { what: "Sugar",              how: "Decrease by 1 tablespoon per cup.", why: "Prevents over-weakening of structure from concentrated sugar." },
  { what: "Liquid",             how: { "3000-5000": "Increase by 1–2 tbsp.", "5000-6500": "Increase by 1–2 tbsp + 1½ tsp per additional 1,000 ft (304 m).", "6500-8000": "Increase by 1–2 tbsp + 1½ tsp per additional 1,000 ft (304 m)." }, why: "Prevents drying out." },
  { what: "Flour",              how: { "3000-5000": "Add 1 tbsp at 3,500 ft (1,066 m).", "5000-6500": "Add 1 tbsp plus 1 more per 1,500 ft (457 m).", "6500-8000": "Add 1 tbsp plus 1 more per 1,500 ft (457 m)." }, why: "Strengthens structure, reduces spread." },
  { what: "Leaveners",          how: "Decrease — see leavener chart.", why: "Cookies rise faster at altitude." },
  { what: "Chilling Time",      how: "Chill dough 30 minutes to 2 hours before baking.", why: "Solidifies fat, helps prevent excessive spreading." },
  { what: "Spreading",          how: "Note: cookies may spread more and turn out thinner. Higher temp + shorter time helps.", why: "Reduced air pressure increases spread rate." },
];

var BREAD_ADJUSTMENTS = [
  { what: "Yeast",              how: "Decrease yeast by 25%.", why: "Reduced air pressure makes dough rise much faster; less yeast slows proofing time." },
  { what: "Water Temperature",  how: "Use slightly colder water than usual.", why: "Lower Desired Dough Temperature (DDT) slows fermentation and overall rise time." },
  { what: "Liquid",             how: "Increase liquid as needed to prevent dry dough.", why: "Conditions at altitude are much drier." },
  { what: "Extra Rise",         how: "Punch dough down twice before forming — give it one extra rise.", why: "Helps develop flavor lost during faster fermentation." },
  { what: "First Rise",         how: "Consider placing dough in the refrigerator for its first rise.", why: "Slows yeast action; gives dough more time to develop flavor." },
  { what: "Flavor Enhancement", how: "Replace up to 25% of the liquid with sourdough starter. If no starter is available, make a quick sponge (yeast + liquid + 1–2 cups flour), refrigerate for a few hours before proceeding.", why: "Quicker fermentation at altitude can result in bland bread; this compensates." },
  { what: "Flour Type",         how: "Consider using high-protein bread flour.", why: "Provides additional strength and structure to bread and pizza dough." },
  { what: "Bowl Size",          how: "Make sure the bowl has plenty of room for the dough to rise.", why: "Faster rise at altitude requires extra headroom." },
];

var PIE_ADJUSTMENTS = [
  { what: "Pie Crust — Liquid",     how: "Add extra water as needed to bring dough together.", why: "Drier conditions at altitude mean pie dough may need more water to roll smoothly. Add a little at a time to avoid tough or soggy crust." },
  { what: "Fruit Pie — Bake Time",  how: "Bake fruit pies longer than sea-level recipes indicate.", why: "Lower boiling point at altitude means fillings take longer to fully thicken and set." },
  { what: "Fruit Pie — Thickener",  how: "Slightly increase pie filling thickener (flour, cornstarch, or Instant ClearJel).", why: "Helps filling set despite lower boiling point." },
  { what: "Pie Crust (general)",    how: "No significant structural adjustments needed — crust is low in moisture.", why: "Low moisture content makes crust relatively altitude-resilient." },
];

var CAKE_ADJUSTMENTS = [
  { what: "Sugar",            how: "Decrease per general guidelines.", why: "Prevents structure collapse from concentrated sugar during the faster rise." },
  { what: "Liquid",           how: "Increase per general guidelines. Prefer extra eggs to add liquid; if only a partial egg is needed, use the white.", why: "Altitude causes faster evaporation; cakes can turn out too dry without extra liquid." },
  { what: "Pan Prep",         how: "Thoroughly coat pans with non-stick spray and line with parchment paper.", why: "Baked goods stick to pans significantly more at higher elevations." },
  { what: "Egg White Cakes (Chiffon, Angel Food)", how: "Whip egg whites to soft peaks only — not stiff peaks.", why: "Air trapped in the whites continues to expand during baking; stiff peaks can cause over-expansion and collapse." },
  { what: "Leaveners",        how: "Decrease per leavener chart.", why: "Cakes rise too fast at altitude, which can cause collapse." },
];

var QUICK_BREAD_ADJUSTMENTS = [
  { what: "General",  how: "Apply the general high-altitude baking guidelines above.", why: "Quick breads are resilient at altitude and don't require many special adjustments beyond the standard ones." },
];

var FRIED_DOUGH_ADJUSTMENTS = [
  { what: "Frying Temperature", how: "Lower frying temperature by 3°F per 1,000 feet of altitude.", why: "Oil behaves differently at altitude; this prevents over-browning before the interior is cooked through." },
  { what: "Cooking Time",       how: "Increase cooking time accordingly.", why: "Lower frying temperature means slower cook-through." },
];

function resetAltitudePanel() {
    const panel = document.getElementById('altitude-panel');
    if (panel) panel.classList.add('hidden');

    // Deselect active bands
    const bandButtons = document.querySelectorAll('.btn-alt-band');
    bandButtons.forEach(btn => btn.classList.remove('active'));

    const content = document.getElementById('altitude-content');
    if (content) {
        content.innerHTML = `
            <div id="altitude-placeholder" style="padding:24px 12px; text-align:center; color:var(--color-text-muted); font-size:var(--text-sm);">
                Select your altitude range above to see adjustments.
            </div>
        `;
    }
}

function initAltitudeAdjuster() {
    const toggleBtn = document.getElementById('btn-toggle-altitude');
    const closeBtn = document.getElementById('btn-close-altitude');
    const panel = document.getElementById('altitude-panel');
    const converterPanel = document.getElementById('converter-panel');
    const contentDiv = document.getElementById('altitude-content');

    if (!toggleBtn || !panel || !contentDiv) return;

    toggleBtn.onclick = () => {
        if (converterPanel) converterPanel.classList.add('hidden');
        showCookingPanel(false);
        panel.classList.toggle('hidden');
    };

    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            panel.classList.add('hidden');
        });
    }

    // Bind Selector Buttons
    const bandButtons = document.querySelectorAll('.btn-alt-band');
    bandButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const isActive = btn.classList.contains('active');
            bandButtons.forEach(b => b.classList.remove('active'));

            if (isActive) {
                // Toggle off
                contentDiv.innerHTML = `
                    <div id="altitude-placeholder" style="padding:24px 12px; text-align:center; color:var(--color-text-muted); font-size:var(--text-sm);">
                        Select your altitude range above to see adjustments.
                    </div>
                `;
            } else {
                // Toggle on
                btn.classList.add('active');
                const band = btn.dataset.band;
                renderAltitudeContent(band);
            }
        });
    });
}

function renderAltitudeContent(band) {
    const contentDiv = document.getElementById('altitude-content');
    if (!contentDiv) return;

    // 1. General Adjustments
    let generalHtml = `
        <h4 style="margin:8px 0 8px 0; font-size:var(--text-sm); color:var(--color-text); text-align:left;">General Baking Adjustments</h4>
        <table class="altitude-table">
            <thead>
                <tr>
                    <th style="width:30%;">Adjustment</th>
                    <th style="width:40%;">Recommended Change</th>
                    <th style="width:30%;">Why</th>
                </tr>
            </thead>
            <tbody>
    `;

    GENERAL_ADJUSTMENTS.forEach(item => {
        const changeText = getGeneralHowText(item.how, band);
        generalHtml += `
            <tr>
                <td><strong>${item.what}</strong></td>
                <td>${changeText}</td>
                <td>${item.why}</td>
            </tr>
        `;
    });

    generalHtml += `
            </tbody>
        </table>
    `;

    // 2. Leavener Reduction Chart
    const leavenerHtml = renderLeavenerChart(band);

    // 3. Specific Adjustments Accordions
    const specificHeader = `
        <h4 style="margin:24px 0 12px 0; font-size:var(--text-sm); color:var(--color-text); text-align:left; border-top:1px solid var(--color-border); padding-top:16px;">Specific Adjustments by Baked Good</h4>
    `;

    const cookiesAccordion = createAccordion("cookies", "Cookies", renderSpecificAdjustments(COOKIE_ADJUSTMENTS, band));
    const breadAccordion = createAccordion("bread", "Yeast Bread, Sourdough & Pizza", renderSpecificAdjustments(BREAD_ADJUSTMENTS, band));
    const pieAccordion = createAccordion("pie", "Pie", renderSpecificAdjustments(PIE_ADJUSTMENTS, band));
    const cakeAccordion = createAccordion("cake", "Cake", renderSpecificAdjustments(CAKE_ADJUSTMENTS, band));
    const quickBreadAccordion = createAccordion("quickbread", "Quick Breads", renderSpecificAdjustments(QUICK_BREAD_ADJUSTMENTS, band));
    const friedDoughAccordion = createAccordion("frieddough", "Doughnuts & Fried Doughs", renderSpecificAdjustments(FRIED_DOUGH_ADJUSTMENTS, band));

    contentDiv.innerHTML = generalHtml + leavenerHtml + specificHeader + cookiesAccordion + breadAccordion + pieAccordion + cakeAccordion + quickBreadAccordion + friedDoughAccordion;

    // Bind accordion headers
    contentDiv.querySelectorAll('.altitude-accordion-header').forEach(header => {
        header.addEventListener('click', () => {
            const accordion = header.closest('.altitude-accordion');
            accordion.classList.toggle('open');
        });
    });
}

function getGeneralHowText(how, band) {
    let text = "";
    if (how.all) {
        text = how.all;
    } else {
        text = how[band] || "";
    }
    if (how.note) {
        text += `<br><span style="font-size:10px; color:var(--color-text-muted); display:block; margin-top:4px;">* ${how.note}</span>`;
    }
    return text;
}

function renderLeavenerChart(band) {
    let html = `
        <h4 style="margin:16px 0 8px 0; font-size:var(--text-sm); color:var(--color-text); text-align:left;">Leavener Reduction Chart</h4>
        <table class="altitude-table">
            <thead>
                <tr>
                    <th>Original</th>
                    <th class="${band === '3000-5000' ? 'active-col' : ''}">3k&ndash;5k ft</th>
                    <th class="${band === '5000-6500' ? 'active-col' : ''}">5k&ndash;6.5k ft</th>
                    <th class="${band === '6500-8000' ? 'active-col' : ''}">6.5k&ndash;8k ft</th>
                </tr>
            </thead>
            <tbody>
    `;
    LEAVENER_CHART.forEach(row => {
        html += `
            <tr>
                <td><strong>${row.original}</strong></td>
                <td class="${band === '3000-5000' ? 'active-col' : ''}">${row["3000-5000"]}</td>
                <td class="${band === '5000-6500' ? 'active-col' : ''}">${row["5000-6500"]}</td>
                <td class="${band === '6500-8000' ? 'active-col' : ''}">${row["6500-8000"]}</td>
            </tr>
        `;
    });
    html += `
            </tbody>
        </table>
        <div class="altitude-callout">
            ${altitudeIcon('tip')} <em>Tip: When a recipe calls for both baking powder and baking soda along with an acidic ingredient (such as buttermilk or sour cream), try switching to all baking powder and regular milk.</em>
        </div>
    `;
    return html;
}

function getSpecificHowText(how, band) {
    if (typeof how === 'string') {
        return how;
    }
    return how[band] || "";
}

function renderSpecificAdjustments(list, band) {
    let html = "";
    list.forEach(item => {
        const howText = getSpecificHowText(item.how, band);
        html += `
            <div class="altitude-row">
                <div style="font-weight:700; color:var(--color-primary); margin-bottom:2px;">${item.what}</div>
                <div style="color:var(--color-text); margin-bottom:2px;"><strong>Adjustment:</strong> ${howText}</div>
                <div style="color:var(--color-text-muted); font-size:11px;"><strong>Why:</strong> ${item.why}</div>
            </div>
        `;
    });
    return html;
}

// Line icons for the baking sections, drawn like the other icons in the app.
const ALTITUDE_ICONS = {
    cookies: '<path d="M12 3a9 9 0 1 0 9 9 3.5 3.5 0 0 1-4.5-3.5A4.5 4.5 0 0 1 12 3z"/><path d="M8.5 9.5h.01M8 14.5h.01M12.5 12.5h.01M14 17h.01"/>',
    bread: '<path d="M6 11a3.5 3.5 0 0 1 .5-6.9h11A3.5 3.5 0 0 1 18 11v7.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 18.5z"/><path d="M10 8.5v3M14 8.5v3"/>',
    pie: '<path d="M4.5 9.5L12 21l7.5-11.5"/><path d="M3 7.5C5.5 4.8 8.6 3.5 12 3.5s6.5 1.3 9 4a1.4 1.4 0 0 1-1.8 2.1C17.2 8.1 14.7 7.5 12 7.5s-5.2.6-7.2 2.1A1.4 1.4 0 0 1 3 7.5z"/><path d="M12 11.5v.01M10.5 14.5h.01M13.5 14.5h.01"/>',
    cake: '<path d="M4 20v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7"/><path d="M2.5 20h19"/><path d="M4 15.5c1.3 1.2 2.7 1.2 4 0s2.7-1.2 4 0 2.7 1.2 4 0 2.7-1.2 4 0"/><path d="M12 11V7.5M12 4.5v.01"/>',
    quickbread: '<path d="M3.5 12.5C3 9 6 6.5 12 6.5s9 2.5 8.5 6z"/><path d="M4.5 12.5l1.2 5.7a1 1 0 0 0 1 .8h10.6a1 1 0 0 0 1-.8l1.2-5.7"/><path d="M8.5 9.8l2-1M13 9.8l2-1"/>',
    frieddough: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M8 7.5l.8.8M16.5 9l-1 .4M7 14l1-.3M15 16.5l-.6-.9"/>',
    tip: '<path d="M9 18h6M10 21h4"/><path d="M8.5 14.5a6 6 0 1 1 7 0c-.6.5-1 1.2-1 2V17h-5v-.5c0-.8-.4-1.5-1-2z"/>'
};
const altitudeIcon = name => `<svg class="altitude-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ALTITUDE_ICONS[name]}</svg>`;

function createAccordion(id, title, content) {
    return `
        <div class="altitude-accordion" id="accordion-${id}">
            <div class="altitude-accordion-header"><span class="altitude-title">${altitudeIcon(id)}${title}</span></div>
            <div class="altitude-accordion-content">${content}</div>
        </div>
    `;
}
