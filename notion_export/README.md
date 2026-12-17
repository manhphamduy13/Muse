# Muse → Notion import package

Import the generated ZIP into Notion using **Settings → Import → HTML**.

- `pages/` contains one HTML file per Muse page, grouped by teamspace.
- `assets/` contains extracted images and downloaded/local covers.
- `*-database.csv` files can be imported separately as Notion databases.
- `*.metadata.json` and `manifest.json` retain Muse-only metadata that Notion's HTML importer cannot represent.
- `source-workspace.muse` is an untouched copy of the source workspace.

Notion does not provide an import format that can restore every app-specific feature automatically. Page icons,
database views/formulas, comments, lock/verification state, and cover assignment may require manual adjustment after import.
The visible content and images are included in the HTML package.
