// State management
const state = {
    principal: 5000000,
    rate: 8.5,
    tenureYears: 20,
    tenureMonths: 240,
    emi: 43391,
    offsetBalance: 1000000,
    monthlySavingsAddition: 15000,

    // Rate change schedule: [{month: number, rate: number}]
    rateChanges: [],

    // Outputs
    normalResults: null,
    offsetResults: null,

    // Table Pagination
    currentScheduleType: 'offset', // 'normal' or 'offset'
    currentPage: 1,
    pageSize: 10,

    // Chart
    activeChartTab: 'balance', // 'balance' or 'interest'
    chartInstance: null
};

// DOM Elements
const DOM = {
    // Inputs & Sliders
    principalInput: document.getElementById('input-principal'),
    principalSlider: document.getElementById('slider-principal'),
    rateInput: document.getElementById('input-rate'),
    rateSlider: document.getElementById('slider-rate'),
    tenureInput: document.getElementById('input-tenure'),
    tenureSlider: document.getElementById('slider-tenure'),
    emiInput: document.getElementById('input-emi'),
    btnResetEmi: document.getElementById('btn-reset-emi'),
    offsetInput: document.getElementById('input-offset'),
    offsetSlider: document.getElementById('slider-offset'),
    monthlySaveInput: document.getElementById('input-monthly-save'),
    monthlySaveSlider: document.getElementById('slider-monthly-save'),

    // Rate Changes
    rateChangesToggle: document.getElementById('rate-changes-toggle'),
    rateChangesBody: document.getElementById('rate-changes-body'),
    rateChangesList: document.getElementById('rate-changes-list'),
    btnAddRateChange: document.getElementById('btn-add-rate-change'),
    rateCountBadge: document.getElementById('rate-count-badge'),

    // Theme Toggle
    themeToggle: document.getElementById('theme-toggle'),

    // Summary Metrics
    valInterestSaved: document.getElementById('val-interest-saved'),
    valInterestSavedPct: document.getElementById('val-interest-saved-pct'),
    valTimeSaved: document.getElementById('val-time-saved'),
    valNewDuration: document.getElementById('val-new-duration'),
    valEffectiveRate: document.getElementById('val-effective-rate'),
    valNominalRate: document.getElementById('val-nominal-rate'),

    // Comparison Table
    tableNormalPayments: document.getElementById('table-normal-payments'),
    tableOffsetPayments: document.getElementById('table-offset-payments'),
    tableDiffPayments: document.getElementById('table-diff-payments'),
    tableNormalInterest: document.getElementById('table-normal-interest'),
    tableOffsetInterest: document.getElementById('table-offset-interest'),
    tableDiffInterest: document.getElementById('table-diff-interest'),
    tableNormalMonths: document.getElementById('table-normal-months'),
    tableOffsetMonths: document.getElementById('table-offset-months'),
    tableDiffMonths: document.getElementById('table-diff-months'),
    tableSavingsGrowth: document.getElementById('table-savings-growth'),

    // Chart tabs
    tabChartBalance: document.getElementById('tab-chart-balance'),
    tabChartInterest: document.getElementById('tab-chart-interest'),

    // Schedule Table & Pagination
    btnScheduleNormal: document.getElementById('btn-schedule-normal'),
    btnScheduleOffset: document.getElementById('btn-schedule-offset'),
    btnExportCsv: document.getElementById('btn-export-csv'),
    scheduleTbody: document.getElementById('schedule-tbody'),
    pagStart: document.getElementById('pag-start'),
    pagEnd: document.getElementById('pag-end'),
    pagTotal: document.getElementById('pag-total'),
    pagCurrent: document.getElementById('pag-current'),
    btnPagPrev: document.getElementById('btn-pag-prev'),
    btnPagNext: document.getElementById('btn-pag-next'),

    // Toast
    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toast-message')
};

// Formatters
const formatCurrency = (val) => {
    return '₹' + Math.round(val).toLocaleString('en-IN');
};

const formatDuration = (totalMonths) => {
    const years = Math.floor(totalMonths / 12);
    const months = totalMonths % 12;
    let result = '';
    if (years > 0) result += `${years} yr${years > 1 ? 's' : ''}`;
    if (months > 0) result += ` ${months} mo${months > 1 ? 's' : ''}`;
    return result.trim() || '0 months';
};

// Calculate standard EMI
function calculateStandardEMI(principal, annualRate, tenureMonths) {
    const monthlyRate = annualRate / 12 / 100;
    if (monthlyRate === 0) return principal / tenureMonths;
    return (principal * monthlyRate * Math.pow(1 + monthlyRate, tenureMonths)) / (Math.pow(1 + monthlyRate, tenureMonths) - 1);
}

// Show Toast Error
function showToast(message) {
    DOM.toastMessage.textContent = message;
    DOM.toast.classList.remove('hidden');
    setTimeout(() => {
        DOM.toast.classList.add('hidden');
    }, 4000);
}

// Resolve the active rate for a given month (1-indexed), taking rate changes into account
// rateChanges: [{month, rate}] sorted ascending by month
function getActiveRate(month, baseRate, sortedRateChanges) {
    let rate = baseRate;
    for (const change of sortedRateChanges) {
        if (month >= change.month) {
            rate = change.rate;
        } else {
            break;
        }
    }
    return rate;
}

// Core Simulation Logic
// rateChanges: optional array of {month: number, rate: number}
function simulateLoan(principal, baseAnnualRate, emi, initialOffset, monthlyAddition, rateChanges = []) {
    // Sort changes ascending by month, filter out invalid entries
    const sortedChanges = rateChanges
        .filter(c => c.month > 0 && c.rate > 0)
        .sort((a, b) => a.month - b.month);

    let outstanding = principal;
    let currentOffset = initialOffset;
    let totalInterest = 0;
    let totalPrincipalPaid = 0;
    let months = 0;
    const schedule = [];
    const maxMonths = 1200; // 100 years max loop protection

    let cumulativeOutstanding = 0;

    while (outstanding > 0.01 && months < maxMonths) {
        const currentMonth = months + 1;
        const annualRate = getActiveRate(currentMonth, baseAnnualRate, sortedChanges);
        const monthlyRate = annualRate / 12 / 100;
        const isRateChangeMonth = sortedChanges.some(c => c.month === currentMonth);

        const prevOutstanding = outstanding;

        // Savings cannot exceed the outstanding loan balance in terms of offsetting interest
        const effectiveOffset = Math.min(currentOffset, outstanding);
        const effectiveBalance = Math.max(outstanding - effectiveOffset, 0);

        const interest = effectiveBalance * monthlyRate;
        let principalPaid = emi - interest;

        if (principalPaid <= 0) {
            return {
                error: `EMI is too low to cover interest at ${annualRate}% from month ${currentMonth}. Increase EMI or reduce the rate.`,
                schedule: [],
                months: 0,
                interest: 0,
                totalPaid: 0,
                effectiveNetRate: 0,
                finalSavings: currentOffset
            };
        }

        let emiPaid = emi;
        if (principalPaid > outstanding) {
            principalPaid = outstanding;
            emiPaid = principalPaid + interest;
        }

        outstanding -= principalPaid;
        totalInterest += interest;
        totalPrincipalPaid += principalPaid;
        cumulativeOutstanding += prevOutstanding;
        months++;

        schedule.push({
            month: months,
            annualRate: annualRate,
            isRateChangeMonth: isRateChangeMonth,
            beginningBalance: prevOutstanding,
            offsetBalance: currentOffset,
            effectiveOffset: effectiveOffset,
            effectiveBalance: effectiveBalance,
            interestPaid: interest,
            principalPaid: principalPaid,
            endingBalance: outstanding,
            cumulativeInterest: totalInterest,
            emiPaid: emiPaid
        });

        // Add monthly savings
        currentOffset += monthlyAddition;
    }

    // Net effective rate calculation
    const effectiveNetRate = cumulativeOutstanding > 0
        ? (totalInterest / cumulativeOutstanding) * 12 * 100
        : 0;

    return {
        error: null,
        months: months,
        interest: totalInterest,
        totalPaid: totalPrincipalPaid + totalInterest,
        effectiveNetRate: effectiveNetRate,
        finalSavings: currentOffset - monthlyAddition,
        rateChanges: sortedChanges,
        schedule: schedule
    };
}

// Perform Calculations and Update Dashboard
function updateCalculations() {
    // Read state values
    state.principal = parseFloat(DOM.principalInput.value) || 0;
    state.rate = parseFloat(DOM.rateInput.value) || 0;
    state.tenureYears = parseInt(DOM.tenureInput.value) || 0;
    state.tenureMonths = state.tenureYears * 12;
    state.emi = parseFloat(DOM.emiInput.value) || 0;
    state.offsetBalance = parseFloat(DOM.offsetInput.value) || 0;
    state.monthlySavingsAddition = parseFloat(DOM.monthlySaveInput.value) || 0;

    // Normal Loan (with rate changes, no offset)
    state.normalResults = simulateLoan(
        state.principal,
        state.rate,
        state.emi,
        0,  // No savings offset
        0,  // No savings additions
        state.rateChanges
    );

    // Offset Loan (with rate changes + savings offset)
    state.offsetResults = simulateLoan(
        state.principal,
        state.rate,
        state.emi,
        state.offsetBalance,
        state.monthlySavingsAddition,
        state.rateChanges
    );

    // Check for errors
    if (state.normalResults.error) {
        showToast('Standard Loan: ' + state.normalResults.error);
        return;
    }
    if (state.offsetResults.error) {
        showToast('BoB Max Savings: ' + state.offsetResults.error);
        return;
    }

    // Render all sections
    renderMetrics();
    renderCharts();
    renderTable();
}

function renderMetrics() {
    const normal = state.normalResults;
    const offset = state.offsetResults;

    const interestSaved = Math.max(normal.interest - offset.interest, 0);
    const interestSavedPct = normal.interest > 0 ? (interestSaved / normal.interest) * 100 : 0;
    const monthsSaved = Math.max(normal.months - offset.months, 0);

    DOM.valInterestSaved.textContent = formatCurrency(interestSaved);
    DOM.valInterestSavedPct.textContent = `${interestSavedPct.toFixed(1)}% saved`;

    DOM.valTimeSaved.textContent = monthsSaved > 0 ? formatDuration(monthsSaved) : '0 months';
    DOM.valNewDuration.textContent = formatDuration(offset.months);

    DOM.valEffectiveRate.textContent = `${offset.effectiveNetRate.toFixed(2)}%`;
    DOM.valNominalRate.textContent = `${state.rate.toFixed(2)}%`;

    // Comparison table
    DOM.tableNormalPayments.textContent = formatCurrency(normal.totalPaid);
    DOM.tableOffsetPayments.textContent = formatCurrency(offset.totalPaid);
    DOM.tableDiffPayments.textContent = '-' + formatCurrency(interestSaved);
    DOM.tableDiffPayments.className = interestSaved > 0 ? 'green-text' : '';

    DOM.tableNormalInterest.textContent = formatCurrency(normal.interest);
    DOM.tableOffsetInterest.textContent = formatCurrency(offset.interest);
    DOM.tableDiffInterest.textContent = '-' + formatCurrency(interestSaved);
    DOM.tableDiffInterest.className = interestSaved > 0 ? 'green-text' : '';

    DOM.tableNormalMonths.textContent = `${normal.months} months (${(normal.months / 12).toFixed(1)} yrs)`;
    DOM.tableOffsetMonths.textContent = `${offset.months} months (${(offset.months / 12).toFixed(1)} yrs)`;
    DOM.tableDiffMonths.textContent = `-${monthsSaved} months (${(monthsSaved / 12).toFixed(1)} yrs)`;
    DOM.tableDiffMonths.className = monthsSaved > 0 ? 'green-text' : '';

    DOM.tableSavingsGrowth.textContent = formatCurrency(offset.finalSavings);
}

// Chart Render Styling Config
function getThemeColors() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    return {
        grid: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(15, 23, 42, 0.05)',
        text: isDark ? '#94a3b8' : '#475569',
        tooltipBg: isDark ? '#1e293b' : '#ffffff',
        tooltipBorder: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(15, 23, 42, 0.1)',
        normalLine: '#f97316',
        offsetLine: '#38bdf8',
        savingsLine: '#10b981',
        rateChangeLine: isDark ? 'rgba(168, 85, 247, 0.6)' : 'rgba(124, 58, 237, 0.5)'
    };
}

// Custom Chart.js plugin: draw vertical lines at rate change months
function buildRateChangePlugin(rateChanges, colors) {
    return {
        id: 'rateChangeLines',
        afterDraw(chart) {
            if (!rateChanges || rateChanges.length === 0) return;
            const { ctx, scales, chartArea } = chart;
            if (!scales.x || !chartArea) return;

            ctx.save();
            rateChanges.forEach(change => {
                const xPos = scales.x.getPixelForValue(change.month);
                if (xPos < chartArea.left || xPos > chartArea.right) return;

                // Dashed vertical line
                ctx.beginPath();
                ctx.setLineDash([4, 4]);
                ctx.strokeStyle = colors.rateChangeLine;
                ctx.lineWidth = 1.5;
                ctx.moveTo(xPos, chartArea.top);
                ctx.lineTo(xPos, chartArea.bottom);
                ctx.stroke();
                ctx.setLineDash([]);

                // Label pill
                const label = `${change.rate}%`;
                ctx.font = 'bold 10px Inter, sans-serif';
                const textWidth = ctx.measureText(label).width;
                const pillW = textWidth + 10;
                const pillH = 18;
                const pillX = Math.min(xPos - pillW / 2, chartArea.right - pillW);
                const pillY = chartArea.top + 4;

                ctx.fillStyle = colors.rateChangeLine;
                ctx.beginPath();
                // Cross-browser rounded rect (ctx.roundRect not universally supported)
                const r = 4;
                ctx.moveTo(pillX + r, pillY);
                ctx.lineTo(pillX + pillW - r, pillY);
                ctx.quadraticCurveTo(pillX + pillW, pillY, pillX + pillW, pillY + r);
                ctx.lineTo(pillX + pillW, pillY + pillH - r);
                ctx.quadraticCurveTo(pillX + pillW, pillY + pillH, pillX + pillW - r, pillY + pillH);
                ctx.lineTo(pillX + r, pillY + pillH);
                ctx.quadraticCurveTo(pillX, pillY + pillH, pillX, pillY + pillH - r);
                ctx.lineTo(pillX, pillY + r);
                ctx.quadraticCurveTo(pillX, pillY, pillX + r, pillY);
                ctx.closePath();
                ctx.fill();

                ctx.fillStyle = '#ffffff';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(label, xPos, pillY + pillH / 2);
            });
            ctx.restore();
        }
    };
}

function renderCharts() {
    const colors = getThemeColors();
    const normal = state.normalResults;
    const offset = state.offsetResults;

    const totalDuration = Math.max(normal.months, offset.months);
    const labels = Array.from({ length: totalDuration + 1 }, (_, i) => i);

    let datasets = [];
    if (state.activeChartTab === 'balance') {
        const normalData = [state.principal];
        for (let i = 0; i < totalDuration; i++) {
            normalData.push(i < normal.schedule.length ? normal.schedule[i].endingBalance : 0);
        }

        const offsetData = [state.principal];
        for (let i = 0; i < totalDuration; i++) {
            offsetData.push(i < offset.schedule.length ? offset.schedule[i].endingBalance : 0);
        }

        const savingsData = [state.offsetBalance];
        for (let i = 0; i < totalDuration; i++) {
            if (i < offset.schedule.length) {
                savingsData.push(offset.schedule[i].offsetBalance);
            } else {
                savingsData.push(offset.finalSavings);
            }
        }

        datasets = [
            {
                label: 'Standard Loan Balance',
                data: normalData,
                borderColor: colors.normalLine,
                backgroundColor: 'rgba(249, 115, 22, 0.03)',
                borderWidth: 2,
                pointRadius: 0,
                tension: 0.1,
                fill: true
            },
            {
                label: 'BoB Max Savings Loan Balance',
                data: offsetData,
                borderColor: colors.offsetLine,
                backgroundColor: 'rgba(56, 189, 248, 0.05)',
                borderWidth: 3,
                pointRadius: 0,
                tension: 0.1,
                fill: true
            },
            {
                label: 'Linked Savings Balance',
                data: savingsData,
                borderColor: colors.savingsLine,
                backgroundColor: 'rgba(16, 185, 129, 0.02)',
                borderWidth: 2,
                borderDash: [5, 5],
                pointRadius: 0,
                tension: 0.1
            }
        ];
    } else {
        const normalInterestData = [0];
        for (let i = 0; i < totalDuration; i++) {
            normalInterestData.push(i < normal.schedule.length ? normal.schedule[i].cumulativeInterest : normal.interest);
        }

        const offsetInterestData = [0];
        for (let i = 0; i < totalDuration; i++) {
            offsetInterestData.push(i < offset.schedule.length ? offset.schedule[i].cumulativeInterest : offset.interest);
        }

        datasets = [
            {
                label: 'Standard Cumulative Interest',
                data: normalInterestData,
                borderColor: colors.normalLine,
                backgroundColor: 'rgba(249, 115, 22, 0.03)',
                borderWidth: 2,
                pointRadius: 0,
                tension: 0.1
            },
            {
                label: 'BoB Max Savings Cumulative Interest',
                data: offsetInterestData,
                borderColor: colors.offsetLine,
                backgroundColor: 'rgba(56, 189, 248, 0.05)',
                borderWidth: 3,
                pointRadius: 0,
                tension: 0.1
            }
        ];
    }

    if (state.chartInstance) {
        state.chartInstance.destroy();
    }

    // Build the rate change annotation plugin for this render
    const sortedChanges = state.rateChanges
        .filter(c => c.month > 0 && c.rate > 0)
        .sort((a, b) => a.month - b.month);

    const ctx = document.getElementById('amortizationChart').getContext('2d');
    state.chartInstance = new Chart(ctx, {
        type: 'line',
        data: { labels, datasets },
        plugins: [buildRateChangePlugin(sortedChanges, colors)],
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'top',
                    labels: {
                        color: colors.text,
                        font: { family: 'Inter', size: 11 }
                    }
                },
                tooltip: {
                    backgroundColor: colors.tooltipBg,
                    titleColor: colors.text,
                    bodyColor: colors.text,
                    borderColor: colors.tooltipBorder,
                    borderWidth: 1,
                    callbacks: {
                        title: (tooltipItems) => {
                            const m = tooltipItems[0].label;
                            const activeRate = getActiveRate(Number(m), state.rate, sortedChanges);
                            return `Month ${m} (${(m / 12).toFixed(1)} yrs) · Rate: ${activeRate}%`;
                        },
                        label: (context) => {
                            let label = context.dataset.label || '';
                            if (label) label += ': ';
                            if (context.parsed.y !== null) label += formatCurrency(context.parsed.y);
                            return label;
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: { color: colors.grid },
                    ticks: {
                        color: colors.text,
                        maxTicksLimit: 12,
                        callback: function (val) {
                            return `Yr ${Math.round(val / 12)}`;
                        }
                    },
                    title: { display: true, text: 'Timeline', color: colors.text }
                },
                y: {
                    grid: { color: colors.grid },
                    ticks: {
                        color: colors.text,
                        callback: function (value) {
                            if (value >= 10000000) return '₹' + (value / 10000000).toFixed(1) + 'Cr';
                            if (value >= 100000) return '₹' + (value / 100000).toFixed(0) + 'L';
                            return '₹' + value.toLocaleString('en-IN');
                        }
                    }
                }
            }
        }
    });
}

// Table Rendering & Pagination
function renderTable() {
    const selectedResults = state.currentScheduleType === 'normal'
        ? state.normalResults
        : state.offsetResults;

    const schedule = selectedResults.schedule;
    const totalItems = schedule.length;
    state.pagTotal = totalItems;

    const totalPages = Math.ceil(totalItems / state.pageSize) || 1;
    if (state.currentPage > totalPages) {
        state.currentPage = totalPages;
    }

    const startIndex = (state.currentPage - 1) * state.pageSize;
    const endIndex = Math.min(startIndex + state.pageSize, totalItems);

    DOM.pagStart.textContent = totalItems === 0 ? 0 : startIndex + 1;
    DOM.pagEnd.textContent = endIndex;
    DOM.pagTotal.textContent = totalItems;
    DOM.pagCurrent.textContent = `Page ${state.currentPage} of ${totalPages}`;

    DOM.btnPagPrev.disabled = state.currentPage === 1;
    DOM.btnPagNext.disabled = state.currentPage === totalPages || totalItems === 0;

    let rowsHTML = '';
    for (let i = startIndex; i < endIndex; i++) {
        const row = schedule[i];
        const rateCellContent = row.isRateChangeMonth
            ? `<span class="rate-change-badge">${row.annualRate.toFixed(2)}%</span>`
            : `<span class="rate-normal">${row.annualRate.toFixed(2)}%</span>`;

        const rowClass = row.isRateChangeMonth ? 'rate-change-row' : '';

        rowsHTML += `
            <tr class="${rowClass}">
                <td>${row.month}</td>
                <td>${rateCellContent}</td>
                <td>${formatCurrency(row.beginningBalance)}</td>
                <td>${formatCurrency(row.offsetBalance)}</td>
                <td>${formatCurrency(row.interestPaid)}</td>
                <td>${formatCurrency(row.principalPaid)}</td>
                <td>${formatCurrency(row.emiPaid)}</td>
                <td>${formatCurrency(row.endingBalance)}</td>
                <td>${formatCurrency(row.cumulativeInterest)}</td>
            </tr>
        `;
    }

    if (totalItems === 0) {
        rowsHTML = `<tr><td colspan="9" style="text-align: center; color: var(--text-muted); padding: 24px;">No schedule data available. Make sure inputs are correct.</td></tr>`;
    }

    DOM.scheduleTbody.innerHTML = rowsHTML;
}

// ============================================================
// Rate Change Schedule UI
// ============================================================

function renderRateChangesList() {
    const list = DOM.rateChangesList;

    // Update badge count
    const count = state.rateChanges.length;
    DOM.rateCountBadge.textContent = count === 0 ? '0 changes' : `${count} change${count > 1 ? 's' : ''}`;
    DOM.rateCountBadge.classList.toggle('has-changes', count > 0);

    if (count === 0) {
        list.innerHTML = '';
        return;
    }

    list.innerHTML = state.rateChanges.map((change, index) => `
        <div class="rate-change-entry" data-index="${index}">
            <div class="rate-change-entry-fields">
                <div class="rate-entry-field">
                    <label>From Month</label>
                    <input
                        type="number"
                        class="rate-entry-input rc-month"
                        data-index="${index}"
                        min="1"
                        max="600"
                        step="1"
                        value="${change.month}"
                        placeholder="e.g. 12"
                    >
                </div>
                <div class="rate-entry-field">
                    <label>New Rate (%)</label>
                    <input
                        type="number"
                        class="rate-entry-input rc-rate"
                        data-index="${index}"
                        min="0.1"
                        max="30"
                        step="0.05"
                        value="${change.rate}"
                        placeholder="e.g. 9.5"
                    >
                </div>
                <div class="rate-entry-label">
                    <span class="rate-change-pill">Yr ${(change.month / 12).toFixed(1)}</span>
                </div>
            </div>
            <button class="btn-remove-rate-change" data-index="${index}" aria-label="Remove rate change">
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
        </div>
    `).join('');

    // Bind change events on new inputs
    list.querySelectorAll('.rc-month').forEach(input => {
        input.addEventListener('input', onRateEntryChange);
    });
    list.querySelectorAll('.rc-rate').forEach(input => {
        input.addEventListener('input', onRateEntryChange);
    });
    list.querySelectorAll('.btn-remove-rate-change').forEach(btn => {
        btn.addEventListener('click', onRemoveRateChange);
    });
}

function onRateEntryChange(e) {
    const index = parseInt(e.target.dataset.index);
    const entry = state.rateChanges[index];
    const isMonthField = e.target.classList.contains('rc-month');

    if (isMonthField) {
        entry.month = parseInt(e.target.value) || 1;
        // Update the year pill
        const pill = e.target.closest('.rate-change-entry').querySelector('.rate-change-pill');
        if (pill) pill.textContent = `Yr ${(entry.month / 12).toFixed(1)}`;
    } else {
        entry.rate = parseFloat(e.target.value) || state.rate;
    }

    updateCalculations();
}

function onRemoveRateChange(e) {
    const index = parseInt(e.currentTarget.dataset.index);
    state.rateChanges.splice(index, 1);
    renderRateChangesList();
    updateCalculations();
}

// Add a new blank rate change entry
DOM.btnAddRateChange.addEventListener('click', () => {
    // Default: next entry starts at tenure midpoint or +12 months from last
    const lastMonth = state.rateChanges.length > 0
        ? state.rateChanges[state.rateChanges.length - 1].month + 12
        : 24;
    state.rateChanges.push({ month: lastMonth, rate: state.rate });
    renderRateChangesList();

    // Expand the panel if collapsed
    DOM.rateChangesBody.classList.add('expanded');
    DOM.rateChangesToggle.classList.add('open');

    updateCalculations();
});

// Collapsible toggle
DOM.rateChangesToggle.addEventListener('click', () => {
    const isOpen = DOM.rateChangesBody.classList.toggle('expanded');
    DOM.rateChangesToggle.classList.toggle('open', isOpen);
});

// ============================================================
// Two-way binding for Range slider and Number inputs
// ============================================================

function linkInputAndSlider(inputId, sliderId) {
    const input = document.getElementById(inputId);
    const slider = document.getElementById(sliderId);

    input.addEventListener('input', () => {
        let val = parseFloat(input.value) || 0;
        const min = parseFloat(input.min);
        const max = parseFloat(input.max);
        if (val < min) val = min;
        if (val > max) val = max;
        slider.value = val;
        recalculateEMIIfNeeded(inputId);
        updateCalculations();
    });

    slider.addEventListener('input', () => {
        input.value = slider.value;
        recalculateEMIIfNeeded(sliderId);
        updateCalculations();
    });
}

// Recalculates standard EMI when loan amount, rate or tenure changes
function recalculateEMIIfNeeded(sourceId) {
    if (sourceId.includes('principal') || sourceId.includes('rate') || sourceId.includes('tenure')) {
        const p = parseFloat(DOM.principalInput.value) || 0;
        const r = parseFloat(DOM.rateInput.value) || 0;
        const tY = parseInt(DOM.tenureInput.value) || 0;
        const tM = tY * 12;
        const standardEMI = Math.round(calculateStandardEMI(p, r, tM));
        DOM.emiInput.value = standardEMI;
        DOM.emiInput.min = Math.round(p * (r / 12 / 100)) + 1;
    }
}

// Bind reset EMI button
DOM.btnResetEmi.addEventListener('click', () => {
    const p = parseFloat(DOM.principalInput.value) || 0;
    const r = parseFloat(DOM.rateInput.value) || 0;
    const tY = parseInt(DOM.tenureInput.value) || 0;
    const tM = tY * 12;
    DOM.emiInput.value = Math.round(calculateStandardEMI(p, r, tM));
    updateCalculations();
});

DOM.emiInput.addEventListener('input', () => updateCalculations());

// Tab Switchers
DOM.tabChartBalance.addEventListener('click', () => {
    DOM.tabChartBalance.classList.add('active');
    DOM.tabChartInterest.classList.remove('active');
    state.activeChartTab = 'balance';
    renderCharts();
});

DOM.tabChartInterest.addEventListener('click', () => {
    DOM.tabChartBalance.classList.remove('active');
    DOM.tabChartInterest.classList.add('active');
    state.activeChartTab = 'interest';
    renderCharts();
});

// Schedule Toggle
DOM.btnScheduleNormal.addEventListener('click', () => {
    DOM.btnScheduleNormal.classList.add('active');
    DOM.btnScheduleOffset.classList.remove('active');
    state.currentScheduleType = 'normal';
    state.currentPage = 1;
    renderTable();
});

DOM.btnScheduleOffset.addEventListener('click', () => {
    DOM.btnScheduleNormal.classList.remove('active');
    DOM.btnScheduleOffset.classList.add('active');
    state.currentScheduleType = 'offset';
    state.currentPage = 1;
    renderTable();
});

// Pagination
DOM.btnPagPrev.addEventListener('click', () => {
    if (state.currentPage > 1) {
        state.currentPage--;
        renderTable();
    }
});

DOM.btnPagNext.addEventListener('click', () => {
    const selectedResults = state.currentScheduleType === 'normal' ? state.normalResults : state.offsetResults;
    const totalPages = Math.ceil(selectedResults.schedule.length / state.pageSize);
    if (state.currentPage < totalPages) {
        state.currentPage++;
        renderTable();
    }
});

// CSV Export (updated with Rate column)
DOM.btnExportCsv.addEventListener('click', () => {
    const selectedResults = state.currentScheduleType === 'normal' ? state.normalResults : state.offsetResults;
    const schedule = selectedResults.schedule;
    if (schedule.length === 0) return;

    let csvContent = 'data:text/csv;charset=utf-8,';
    csvContent += 'Month,Rate (%),Rate Change,Beginning Balance,Savings Offset,Interest Charged,Principal Repaid,EMI Paid,Ending Balance,Cumulative Interest\r\n';

    schedule.forEach(row => {
        csvContent += `${row.month},${row.annualRate.toFixed(2)},${row.isRateChangeMonth ? 'YES' : ''},${row.beginningBalance.toFixed(2)},${row.offsetBalance.toFixed(2)},${row.interestPaid.toFixed(2)},${row.principalPaid.toFixed(2)},${row.emiPaid.toFixed(2)},${row.endingBalance.toFixed(2)},${row.cumulativeInterest.toFixed(2)}\r\n`;
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `bob_max_savings_${state.currentScheduleType}_schedule.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
});

// Theme Switcher
DOM.themeToggle.addEventListener('click', () => {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('bob-savings-theme', newTheme);
    renderCharts();
});

// Initialize
function init() {
    const savedTheme = localStorage.getItem('bob-savings-theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);

    linkInputAndSlider('input-principal', 'slider-principal');
    linkInputAndSlider('input-rate', 'slider-rate');
    linkInputAndSlider('input-tenure', 'slider-tenure');
    linkInputAndSlider('input-offset', 'slider-offset');
    linkInputAndSlider('input-monthly-save', 'slider-monthly-save');

    renderRateChangesList();
    recalculateEMIIfNeeded('input-principal');
    updateCalculations();
}

window.addEventListener('DOMContentLoaded', init);
