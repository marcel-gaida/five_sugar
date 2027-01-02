/**
 * KitchenKeeper: the ingredient converter: cups, grams and ounces.
 */

function parseMixed(str) {
    if (!str) return { isRange: false, val: 0 };
    str = str.toString().trim().toLowerCase();
    if (str.includes(" to ")) {
        const parts = str.split(" to ");
        const start = parseSingleValue(parts[0]);
        const end = parseSingleValue(parts[1]);
        return { isRange: true, start, end, val: (start + end) / 2 };
    }
    return { isRange: false, val: parseSingleValue(str) };
}

function parseSingleValue(str) {
    str = str.trim();
    if (!str) return 0;
    const parts = str.split(/[\s-]+/);
    if (parts.length > 1) {
        let total = 0;
        for (const p of parts) {
            total += parseFraction(p);
        }
        return total;
    }
    return parseFraction(str);
}

function parseFraction(str) {
    if (str.includes("/")) {
        const fParts = str.split("/");
        if (fParts.length === 2) {
            const num = parseFloat(fParts[0]);
            const den = parseFloat(fParts[1]);
            if (!isNaN(num) && !isNaN(den) && den !== 0) {
                return num / den;
            }
        }
    }
    const val = parseFloat(str);
    return isNaN(val) ? 0 : val;
}

function parseBaseVolume(volumeStr) {
    const volLower = volumeStr.toLowerCase().trim();
    let cleanVol = volLower;
    if (volLower.includes("(")) {
        cleanVol = volLower.split("(")[0].trim();
    }
    const unitMatch = cleanVol.match(/(cups?|tablespoons?|teaspoons?|tbsp|tsp)/);
    if (!unitMatch) {
        return null;
    }
    const unit = unitMatch[0];
    const numStr = cleanVol.split(unit)[0].trim();
    const parsedNum = parseMixed(numStr);
    return { amount: parsedNum.val, unit };
}

function toTbsp(amount, unit) {
    const u = unit.toLowerCase();
    if (u.includes("cup")) {
        return amount * 16;
    } else if (u.includes("tablespoon") || u === "tbsp") {
        return amount;
    } else if (u.includes("teaspoon") || u === "tsp") {
        return amount / 3;
    }
    return 0;
}

function getWholeItemUnit(volumeStr) {
    const volLower = volumeStr.toLowerCase();
    if (volLower.includes("cup") || volLower.includes("tablespoon") || volLower.includes("teaspoon") || volLower.includes("tbsp") || volLower.includes("tsp")) {
        return null;
    }
    const match = volumeStr.match(/^\d+\s*(.*)$/);
    if (match && match[1]) {
        return match[1].trim();
    }
    return volumeStr.trim();
}

function getDisplayName(item) {
    if (typeof KA_INGREDIENTS === 'undefined') return item.name;
    const duplicates = KA_INGREDIENTS.filter(x => x.name === item.name);
    if (duplicates.length > 1) {
        let volDisplay = item.volume;
        volDisplay = volDisplay.replace("teaspoons", "tsp").replace("teaspoon", "tsp");
        volDisplay = volDisplay.replace("tablespoons", "tbsp").replace("tablespoon", "tbsp");
        return `${item.name} — ${volDisplay}`;
    }
    return item.name;
}

function formatVolume(tbspVal) {
    const cups = tbspVal / 16;
    const tsp = tbspVal * 3;
    const fractions = [
        { val: 0.25, label: "1/4 cup" },
        { val: 1/3, label: "1/3 cup" },
        { val: 0.5, label: "1/2 cup" },
        { val: 2/3, label: "2/3 cup" },
        { val: 0.75, label: "3/4 cup" },
        { val: 1.0, label: "1 cup" }
    ];

    let cupStr = "";
    if (cups >= 0.25) {
        const wholeCups = Math.floor(cups);
        const remainder = cups - wholeCups;
        if (remainder < 0.05) {
            cupStr = wholeCups > 0 ? `${wholeCups} cup${wholeCups > 1 ? 's' : ''}` : "";
        } else {
            let bestFraction = null;
            let minDiff = 0.05;
            for (const f of fractions) {
                const diff = Math.abs(remainder - f.val);
                if (diff < minDiff) {
                    minDiff = diff;
                    bestFraction = f;
                }
            }
            if (bestFraction) {
                if (wholeCups > 0) {
                    cupStr = `${wholeCups} ${bestFraction.label}`;
                } else {
                    cupStr = bestFraction.label;
                }
            } else {
                cupStr = `${cups.toFixed(2)} cups`;
            }
        }
    }

    if (tbspVal >= 16) {
        return `${cups.toFixed(2)} cups (${tbspVal.toFixed(2)} tablespoons)`;
    } else if (tbspVal >= 1) {
        if (cupStr) {
            return `${tbspVal.toFixed(2)} tablespoons (${cupStr})`;
        } else {
            return `${tbspVal.toFixed(2)} tablespoons`;
        }
    } else {
        return `${tsp.toFixed(2)} teaspoons`;
    }
}

function formatVolumeBreakdown(amount, unit) {
    let tbsp = 0;
    if (unit === 'cup') tbsp = amount * 16;
    else if (unit === 'tablespoon') tbsp = amount;
    else if (unit === 'teaspoon') tbsp = amount / 3;

    const cups = tbsp / 16;
    const teaspoons = tbsp * 3;
    return `${cups.toFixed(3)} cups / ${tbsp.toFixed(2)} tablespoons / ${teaspoons.toFixed(2)} teaspoons`;
}

function resetConverterPanel() {
    const panel = document.getElementById('converter-panel');
    if (panel) panel.classList.add('hidden');
    const searchInput = document.getElementById('converter-search-input');
    if (searchInput) searchInput.value = '';
    const amountInput = document.getElementById('converter-amount-input');
    if (amountInput) amountInput.value = '';
    const resultsContainer = document.getElementById('converter-results-container');
    if (resultsContainer) {
        resultsContainer.innerHTML = '';
        resultsContainer.classList.add('hidden');
    }
    const resultsDiv = document.getElementById('converter-search-results');
    if (resultsDiv) resultsDiv.classList.add('hidden');
    if (state.converter) {
        state.converter.selectedIngredient = null;
    }
}

function initConverter() {
    const toggleBtn = document.getElementById('btn-toggle-converter');
    const closeBtn = document.getElementById('btn-close-converter');
    const panel = document.getElementById('converter-panel');
    const searchInput = document.getElementById('converter-search-input');
    const resultsDiv = document.getElementById('converter-search-results');
    const amountInput = document.getElementById('converter-amount-input');
    const unitSelect = document.getElementById('converter-unit-select');
    const runBtn = document.getElementById('btn-run-conversion');
    const resultsContainer = document.getElementById('converter-results-container');

    if (!toggleBtn || !panel || !searchInput || !resultsDiv || !amountInput || !unitSelect || !runBtn || !resultsContainer) return;

    // Create Fuse instance
    let fuse = null;
    if (typeof Fuse !== 'undefined' && typeof KA_INGREDIENTS !== 'undefined') {
        fuse = new Fuse(KA_INGREDIENTS, {
            keys: ['name'],
            threshold: 0.4
        });
    }

    toggleBtn.onclick = () => {
        const altPanel = document.getElementById('altitude-panel');
        if (altPanel) altPanel.classList.add('hidden');
        showCookingPanel(false);
        panel.classList.toggle('hidden');
        if (!panel.classList.contains('hidden')) {
            searchInput.focus();
        }
    };

    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            panel.classList.add('hidden');
        });
    }

    // Search Autocomplete
    searchInput.addEventListener('input', () => {
        const query = searchInput.value.trim();
        resultsDiv.innerHTML = '';
        if (!query || !fuse) {
            resultsDiv.classList.add('hidden');
            return;
        }

        const matches = fuse.search(query);
        if (matches.length === 0) {
            resultsDiv.classList.add('hidden');
            return;
        }

        matches.slice(0, 10).forEach(m => {
            const item = m.item;
            const div = document.createElement('div');
            div.className = 'converter-autocomplete-item';
            div.textContent = getDisplayName(item);
            div.addEventListener('click', () => {
                state.converter.selectedIngredient = item;
                searchInput.value = item.name;
                resultsDiv.classList.add('hidden');

                // Check if whole-item
                const wholeUnit = getWholeItemUnit(item.volume);
                if (wholeUnit) {
                    unitSelect.innerHTML = `<option value="${wholeUnit}">${wholeUnit}</option>`;
                    unitSelect.disabled = true;
                } else {
                    unitSelect.innerHTML = `
                        <option value="cup">cup</option>
                        <option value="tablespoon">tablespoon</option>
                        <option value="teaspoon">teaspoon</option>
                        <option value="gram">gram</option>
                        <option value="ounce">ounce</option>
                    `;
                    unitSelect.disabled = false;
                }
                amountInput.focus();
            });
            resultsDiv.appendChild(div);
        });

        resultsDiv.classList.remove('hidden');
    });

    // Close search dropdown on click outside
    document.addEventListener('click', (e) => {
        if (!e.target.closest('#converter-search-input') && !e.target.closest('#converter-search-results')) {
            resultsDiv.classList.add('hidden');
        }
    });

    // Calculate button
    runBtn.addEventListener('click', () => {
        const ingredient = state.converter.selectedIngredient;
        const amountStr = amountInput.value.trim();

        resultsContainer.innerHTML = '';
        resultsContainer.classList.add('hidden');

        if (!ingredient) {
            resultsContainer.innerHTML = '<div style="color:var(--color-danger); font-size:var(--text-sm);">Please select an ingredient.</div>';
            resultsContainer.classList.remove('hidden');
            return;
        }

        if (!amountStr || parseFloat(amountStr) <= 0) {
            resultsContainer.innerHTML = '<div style="color:var(--color-danger); font-size:var(--text-sm);">Please enter an amount.</div>';
            resultsContainer.classList.remove('hidden');
            return;
        }

        const inputAmount = parseFloat(amountStr);
        const inputUnit = unitSelect.value;

        const wholeUnit = getWholeItemUnit(ingredient.volume);

        const gramsInfo = parseMixed(ingredient.grams);
        const ouncesInfo = parseMixed(ingredient.ounces);
        const isRange = gramsInfo.isRange || ouncesInfo.isRange;

        let outputHtml = '';

        if (wholeUnit) {
            const baseCountMatch = ingredient.volume.match(/^\d+/);
            const baseCount = baseCountMatch ? parseInt(baseCountMatch[0], 10) : 1;
            const scale = inputAmount / baseCount;

            let gramsText = '';
            let ouncesText = '';

            if (gramsInfo.isRange) {
                const minG = gramsInfo.start * scale;
                const maxG = gramsInfo.end * scale;
                gramsText = `${minG.toFixed(1)}–${maxG.toFixed(1)}g`;
            } else {
                gramsText = `${(gramsInfo.val * scale).toFixed(1)}g`;
            }

            if (ouncesInfo.isRange) {
                const minOz = ouncesInfo.start * scale;
                const maxOz = ouncesInfo.end * scale;
                ouncesText = `${minOz.toFixed(2)}–${maxOz.toFixed(2)}oz`;
            } else {
                ouncesText = `${(ouncesInfo.val * scale).toFixed(2)}oz`;
            }

            outputHtml = `
                <div style="font-weight:700; font-size:var(--text-base); color:var(--color-primary); margin-bottom:8px;">${inputAmount} ${wholeUnit} =</div>
                <div style="font-size:var(--text-sm); color:var(--color-text); margin-bottom:4px;"><strong>Weight:</strong> ${gramsText} (${ouncesText})</div>
            `;
        } else {
            const baseVol = parseBaseVolume(ingredient.volume);
            if (!baseVol) {
                resultsContainer.innerHTML = '<div style="color:var(--color-danger); font-size:var(--text-sm);">Error: Could not parse base volume of ingredient.</div>';
                resultsContainer.classList.remove('hidden');
                return;
            }

            const baseTbsp = toTbsp(baseVol.amount, baseVol.unit);
            const isWeightInput = (inputUnit === 'gram' || inputUnit === 'ounce');

            if (isWeightInput) {
                let scale = 0;
                if (inputUnit === 'gram') {
                    scale = inputAmount / gramsInfo.val;
                } else {
                    scale = inputAmount / ouncesInfo.val;
                }

                const outputTbsp = baseTbsp * scale;
                const volString = formatVolume(outputTbsp);

                let gramsVal = gramsInfo.val * scale;
                let ouncesVal = ouncesInfo.val * scale;

                outputHtml = `
                    <div style="font-weight:700; font-size:var(--text-base); color:var(--color-primary); margin-bottom:8px;">${inputAmount} ${inputUnit}${inputAmount > 1 ? 's' : ''} =</div>
                    <div style="font-size:var(--text-sm); color:var(--color-text); margin-bottom:4px;"><strong>Volume:</strong> ${volString}</div>
                    <div style="font-size:var(--text-xs); color:var(--color-text-muted);">Equivalent to ${gramsVal.toFixed(1)}g (${ouncesVal.toFixed(2)}oz)</div>
                `;
            } else {
                const inputTbsp = toTbsp(inputAmount, inputUnit);
                const scale = inputTbsp / baseTbsp;

                let gramsText = '';
                let ouncesText = '';

                if (gramsInfo.isRange) {
                    const minG = gramsInfo.start * scale;
                    const maxG = gramsInfo.end * scale;
                    gramsText = `${minG.toFixed(1)}–${maxG.toFixed(1)}g`;
                } else {
                    gramsText = `${(gramsInfo.val * scale).toFixed(1)}g`;
                }

                if (ouncesInfo.isRange) {
                    const minOz = ouncesInfo.start * scale;
                    const maxOz = ouncesInfo.end * scale;
                    ouncesText = `${minOz.toFixed(2)}–${maxOz.toFixed(2)}oz`;
                } else {
                    ouncesText = `${(ouncesInfo.val * scale).toFixed(2)}oz`;
                }

                const breakdown = formatVolumeBreakdown(inputAmount, inputUnit);

                outputHtml = `
                    <div style="font-weight:700; font-size:var(--text-base); color:var(--color-primary); margin-bottom:8px;">${inputAmount} ${inputUnit}${inputAmount > 1 ? 's' : ''} =</div>
                    <div style="font-size:var(--text-sm); color:var(--color-text); margin-bottom:4px;"><strong>Weight:</strong> ${gramsText} (${ouncesText})</div>
                    <div style="font-size:var(--text-xs); color:var(--color-text-muted); margin-bottom:4px;"><strong>Breakdown:</strong> ${breakdown}</div>
                `;
            }
        }

        if (isRange) {
            outputHtml += `
                <div style="margin-top:8px; padding-top:8px; border-top:1px dashed var(--color-border); font-size:10px; color:var(--color-text-muted); line-height:1.3;">
                    Note: Volume-to-weight conversions for fresh produce or non-standardized ingredients are approximate due to variable density (e.g., moisture content, size variation, packing tightness).
                </div>
            `;
        }

        resultsContainer.innerHTML = outputHtml;
        resultsContainer.classList.remove('hidden');
    });
}
