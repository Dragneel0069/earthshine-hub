# ZeroGraph release history

## 1.2.0

- Added annual energy, water and waste inputs and BRSR disclosure exports, including discharge destinations, waste categories and disposal methods.
- Added market-based Scope 2 calculations for purchased electricity using contractual and unmatched factors.
- Added CSV batch requests for suppliers with a preview, duplicate checks and atomic creation.
- Added local XBRL value comparison and downloadable results for selected BRSR disclosures.

## 1.1.1

- Removed the carbon credit marketplace, its ordering screens and unused dependencies.
- Paused online payments in the browser, both API paths and Supabase. Business enquiries remain available.
- Preserved the financial year on calculator links, reloads and new tabs.
- Improved mobile navigation, keyboard controls, text contrast and heading structure.
- Added checks for billing mode, retired routes and financial year continuity.

## 1.1.0

- Added /api/v1 endpoints with compatibility checks for all existing API URLs.
- Added production probes, hosting configuration, escalation procedures and incident reviews.
- Removed unused Drizzle tooling and its deprecated loader dependencies from the deployed client.
- Preserved the Business enquiry path while live checkout awaits merchant activation.
