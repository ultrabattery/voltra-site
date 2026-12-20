# VOLTRA – אתר מטענים לסוללות ליתיום

Static site (no build step) hosted on GitHub Pages. Hebrew, RTL. Orders go out via WhatsApp (wa.me link), no payments on site.

## Files
- `index.html` – layout + CSS (sections: nav, hero, products, matcher, delivery, FAQ, footer, cart drawer).
- `app.js` – loads data, renders products/matcher/FAQ/cart, builds the WhatsApp order message.
- `config.js` – `SHEET_ID` of the Google Sheet. Empty = use `data/*.csv`.
- `data/products.csv`, `data/settings.csv` – fallback data, same columns as the sheet tabs.
- `voltra-sheet.xlsx` – template to create the Google Sheet.

## Data (Google Sheet, tabs `products` and `settings`)
- products: `voltage, charge_voltage, series, amps, price, in_stock (כן/לא), description, show (כן/לא)`
- settings (`key,value`): `whatsapp` (972…), `cutoff` (14:00), `announcement` (yellow banner, empty = hidden), `payments` and `connectors` (values separated by `|`)
- Sheet must be shared "Anyone with the link – Viewer". Read via gviz CSV endpoint.

## Rules
- Prices, stock, phone and texts that change often belong in the sheet, not in code.
- Any value from the sheet is inserted with `esc()` / textContent – keep it that way.
- Keep it a plain static site: no frameworks, no build. Test mobile (390px) first.
- After changes: commit and push to `main` – GitHub Pages deploys automatically.
