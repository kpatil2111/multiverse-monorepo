# BoB Max Savings Calculator 💰

A fully client-side web app that helps Bank of Baroda (BoB) **Max Savings** home loan holders visualise how their linked savings account reduces interest and shortens loan tenure.

Compare your standard home loan against the offset loan scenario — with support for future rate changes, custom EMI overrides, and a full month-by-month amortisation schedule.

---

## Features

- **Offset Loan Simulation** — models the BoB Max Savings account where your savings balance is subtracted from the outstanding principal before interest is charged each month
- **Side-by-side Comparison** — total payments, interest paid, and loan duration for standard vs. offset loan
- **Key Savings Metrics** — interest saved (₹ and %), time saved, effective net rate vs. nominal rate
- **Rate Change Schedule** — add multiple future rate changes (e.g., RBI policy adjustments) at any month; charts annotate rate-change months with dashed vertical lines
- **Interactive Charts** — loan balance & savings growth chart, or cumulative interest chart; toggle between them
- **Full Amortisation Table** — paginated month-by-month schedule for both standard and offset scenarios, with CSV export
- **Light / Dark Mode** — theme toggle persists during the session
- **Zero backend** — runs entirely in the browser with no server required

---

## Tech Stack

| Layer | Technology |
|---|---|
| Structure | HTML5 |
| Styling | Vanilla CSS (custom design system, glassmorphism) |
| Logic | Vanilla JavaScript (ES6+) |
| Charts | [Chart.js](https://www.chartjs.org/) via CDN |
| Fonts | Inter + Outfit (Google Fonts) |

---

## Project Structure

```
bob_max_savings_calculator/
├── index.html      # App shell, all UI markup
├── style.css       # Full design system & component styles
└── app.js          # State management, loan simulation engine, chart & table rendering
```

---

## Getting Started

### Prerequisites

- Any modern web browser (Chrome, Firefox, Safari, Edge)
- No Node.js, Python, or server required

### Running Locally

**Option 1 — Open directly:**

```bash
# Just open index.html in your browser
open bob_max_savings_calculator/index.html
```

**Option 2 — Serve with a local HTTP server (recommended to avoid CORS quirks with fonts):**

```bash
# Using Python
cd bob_max_savings_calculator
python3 -m http.server 8080
# Open http://localhost:8080
```

```bash
# Using Node.js npx
cd bob_max_savings_calculator
npx -y serve .
```

---

## How to Use

### 1. Set Loan Parameters

Use the sliders or number inputs in the **Loan & Savings Parameters** panel on the left:

| Parameter | Description |
|---|---|
| **Loan Amount (₹)** | Your total principal (e.g., ₹50,00,000) |
| **Interest Rate (%)** | Your current annual interest rate |
| **Loan Tenure (yrs)** | Original loan term in years |
| **Monthly EMI (₹)** | Auto-calculated from standard formula; override manually if needed |

> Click **Reset** next to EMI to revert to the standard calculated EMI at any time.

### 2. Configure Your Savings Offset

| Parameter | Description |
|---|---|
| **Current Savings Balance (₹)** | Amount currently in your BoB Max Savings linked account |
| **Monthly Savings Addition (₹)** | How much you add to the savings account each month |

The calculator assumes your savings balance grows by the monthly addition each month and is never withdrawn.

### 3. Add Future Rate Changes (Optional)

Click **Rate Change Schedule** to expand the panel. Use **+ Add Rate Change** to schedule future interest rate adjustments:

- **From Month** — the calendar month (1-indexed) when the new rate kicks in
- **New Rate (%)** — the rate that applies from that month onwards

Rate-change months are highlighted in the amortisation table and annotated on charts with a dashed vertical line and a rate pill label.

### 4. Read the Dashboard

#### Summary Metrics
| Metric | What it means |
|---|---|
| **Interest Saved** | Total interest you avoid by keeping savings in the offset account |
| **Time Saved** | How many months earlier you clear the loan |
| **Effective Net Rate** | Your real average rate after offset benefit |
| **New Loan Duration** | Actual months to pay off the offset loan |

#### Charts
- **Balance Chart** — shows how the outstanding loan balance (orange = standard, blue = offset) falls over time, plus the growing savings balance (green)
- **Cumulative Interest Chart** — compares total interest accrued month-by-month for both scenarios

#### Amortisation Schedule
Switch between **Standard** and **Offset** schedules. Each row shows:
`Month | Rate | Opening Balance | Savings Balance | Interest | Principal | EMI | Closing Balance | Cumulative Interest`

Click **Export CSV** to download the full schedule as a spreadsheet.

---

## How the Simulation Works

Each month the engine:

1. Looks up the applicable rate (base rate or a scheduled future rate)
2. Computes the **effective balance** = `max(outstanding − savings, 0)`
3. Charges interest only on the effective balance
4. Deducts interest from EMI to find the principal repayment
5. Grows the savings balance by the monthly addition

This closely mirrors how BoB Max Savings (and most offset home loan products) calculate interest daily/monthly.

---

## Customisation

All simulation defaults live at the top of [`app.js`](app.js):

```js
const state = {
    principal: 5000000,       // ₹50 lakhs
    rate: 8.5,                // 8.5% p.a.
    tenureYears: 20,          // 20-year loan
    emi: 43391,               // auto-calculated
    offsetBalance: 1000000,   // ₹10 lakhs savings
    monthlySavingsAddition: 15000, // ₹15k/month addition
    ...
};
```

Adjust these to set the starting values when the page loads.

---

## Disclaimer

This tool is for **informational and illustrative purposes only**. Actual savings depend on BoB's specific product terms, daily interest calculation methodology, minimum balance requirements, and any applicable fees. Always verify results with your bank before making financial decisions.
