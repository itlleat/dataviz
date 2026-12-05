# Northstar

A client-side React dashboard for turning tabular data into a focused, presentation-ready overview.

## Get started

Requires Node.js 18 or newer.

```sh
npm install
npm run dev
```

Open the local address printed by Vite. Run `npm test` for the data-processing tests and `npm run build` for a production build.

## Using the dashboard

- Start with the sample data, or choose **Import data** to open a CSV or `.xlsx` file. The first row is used as column names; for workbooks, the first worksheet is imported. Export a Google Sheet as CSV or Excel (`.xlsx`) before importing it. Live Google Sheets links and legacy `.xls` files are not supported.
- Use **Field mapping** to select a numeric metric and, optionally, date and category fields. Dates in `YYYY-MM-DD` or `MM/DD/YYYY` format are recognized. Values are summed; the average is per numeric record. Date filters are relative to the latest date in the dataset, and comparisons use the immediately preceding equal-length period when data exists.
- Use **New dataset** to define columns for manual entry, then add rows and map the fields. Filter by time or category, edit or add records with **Edit data**, and use **Export CSV** to download the filtered records. Editing always shows all records, regardless of filters.
- Use **Customize** for a colorblind-friendly palette. **Print / PDF** opens the browser print dialog, where you can save the dashboard as a PDF.

Data is processed locally in your browser and is not uploaded to a server. Changes are held in memory only and are lost when the page is reloaded; export your data to keep a copy.