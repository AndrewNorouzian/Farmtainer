# Farmtainer

**v0.1.0 · Frontend MVP**

[Open the live demo](https://andrewnorouzian.github.io/Farmtainer/) · [Open version 2](https://andrewnorouzian.github.io/Farmtainer/v2/)

Version 2 is a prebuilt copy in `public/v2`. Its source is not in this repository.

The Farm Tainers is an English-language workspace for managing farms, greenhouses, gardens, and custom growing sites. Each site is called a **Tainer**. This release runs entirely in the browser with sample data and simulated operations.

## What you can try

- Open **Tainers** to select a workspace or create one. The central **Users**, **Settings**, **Billing**, and **Reports** pages cover sample roles, assignments, account preferences, invoices, and aggregate metrics.
- Open **Willow Creek Farm** to review irrigation, growing areas, equipment, alerts, and activity logs. Use **Irrigation** to start a simulated run and queue another zone.
- Open **Maps** to switch between satellite and schematic views and toggle map layers. Use **Tainer settings → Map settings** to enter farm coordinates, draw zone boundaries, and place equipment.
- Use **Tainer settings** to update the Tainer photo. Use **Reports & logs** to export activity as CSV.
- Use the **Owner** menu in the top bar to preview the workspace as another user and role.
- Open the **Assistant** button on the Tainers page or in any Tainer to try the demo farm assistant. On the Tainers page it works across all Tainers. It answers questions about status, zones, offline devices, and recent activity, and can start or stop a run after you confirm. In Chrome, Edge, and Safari you can also speak to it with the microphone button and have replies read aloud. It is rule-based, with no AI connected; actions go through the same safety checks as the buttons and are logged as *Assistant (demo)*. See [`src/Assistant.tsx`](src/Assistant.tsx) for how to connect a real model.

User assignments, irrigation, and payments are simulated. Programs start manually; their times are saved but do not trigger runs. Data stays in the current browser and is stored separately for each site address. The satellite view requires internet access, and its initial sample location is illustrative.

## Deployment

Every push to `main` builds the site and publishes it to GitHub Pages through [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml). The site is served at [andrewnorouzian.github.io/Farmtainer](https://andrewnorouzian.github.io/Farmtainer/).

One-time setup, if Pages is not yet enabled:

1. Make the repository public. GitHub Pages on a private repository requires a paid plan.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. In **Actions**, run **Deploy to GitHub Pages**, or push any commit to `main`.

A run takes about a minute. Check the **Actions** tab for its status.

## Run locally

Use Node.js 24 LTS and npm.

**Windows:** double-click **Start-Farm.cmd** and keep its terminal open while using the site. On the first run it installs the project dependencies. The local address is [127.0.0.1:5173](http://127.0.0.1:5173/).

**Any platform:** open a terminal in the project folder and run the following commands.

```sh
npm ci
npm run dev
```

On Windows PowerShell, use `npm.cmd` in place of `npm`.

To build and preview the static output, run the following commands. The build writes deployable files to `dist/`.

```sh
npm run build
npm run preview
```

## Tests

The tests cover the irrigation safety rules and dashboard logic. Node.js 24 runs them directly:

```sh
node --test tests/*.test.mjs
```

On Node.js 22, add `--experimental-strip-types` after `node`.

## Design

The visual theme is minimalist: flat white surfaces with hairline borders on an off-white page (`#F7F7F5`), with light and dark modes. All styles live in one file, [`src/app.css`](src/app.css). Its last section holds the design settings: change the custom properties there to restyle the whole app.

| Colour | Hex | Used for |
| --- | --- | --- |
| Sky blue | `#28B4F0` | Buttons, toggles, selected items, charts and online status |
| Deep blue | `#09679A` | Links and small blue text |
| Coral | `#FF614C` | Highlights such as the peak day, logo and avatar |
| Gold | `#F5B400` · text `#8A5A00` | Warnings, such as a missing valve or an offline sensor |
| Crimson | `#C01048` | Stop actions and errors |

Text uses Plus Jakarta Sans, with Vazirmatn for Persian.

## Project notes

- Code identifiers, storage keys, and page addresses still use the earlier name *trainer* (for example `#trainers` and `farm-trainers-v1`). Renaming them would reset data saved in existing browsers.
- [SITE_SPEC.md](SITE_SPEC.md) holds the approved simulator rules (Persian).
- [PROJECT-LOG.md](PROJECT-LOG.md) records approved changes (Persian).
- The [Persian setup guide](Guide-FA.html) gives step-by-step Windows instructions.
