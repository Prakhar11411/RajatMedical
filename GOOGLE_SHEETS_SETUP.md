# Google Sheets Setup for Rajat Medical Store

Update your medicine list in 1–2 minutes for free using Google Sheets.

## 1. Import the template
1. Open [Google Sheets](https://sheets.google.com) and create a new spreadsheet.
2. Click **File → Import → Upload** and select `medicines-template.csv`.
3. Choose **Replace current sheet** and click **Import data**.

### Columns
- `name`: Medicine name and pack size (required)
- `status`: `ok` (In stock) or `low` (Limited stock) — you can also type `In stock` or `Limited stock`, or leave blank (auto-marks `low` if quantity ≤ 10)
- `quantity`: Available stock count
- `mrp`: Maximum Retail Price (number, e.g. `22.50`)
- `purchaseRate`: Optional purchase rate (leave blank if you don't want to publish cost prices)

## 2. Publish as CSV
1. In Google Sheets, click **File → Share → Publish to web**.
2. Select your sheet tab (not "Entire Document").
3. Change **Web page** to **Comma-separated values (.csv)**.
4. Click **Publish** and copy the generated link.

## 3. Paste the URL into `data.js`
Open `data.js` and paste your link into `medicinesCsvUrl`:

```js
medicinesCsvUrl: 'https://docs.google.com/spreadsheets/d/e/YOUR_ID/pub?gid=0&single=true&output=csv'
```

## Fallback behavior
1. **Live:** Loads fresh data from your Google Sheet and saves a snapshot in the visitor's browser (`localStorage`).
2. **Offline / error fallback:** If the sheet fails to load or times out (8s), the site automatically shows the **last successfully updated snapshot** with its exact saved timestamp.
3. **First-time fallback:** If no cached snapshot exists yet, it falls back to the built-in `medicines` array in `data.js`.

> **Privacy note:** A published Google Sheet CSV is publicly readable. Leave the `purchaseRate` column blank (or remove it) if you do not want customers to see wholesale cost rates.
