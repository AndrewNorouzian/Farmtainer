# The Farm Trainers

**v0.1.0 · Frontend MVP**

[Open the live demo on GitHub Pages](https://alirezakargar.github.io/The-Farm-Trainers-site/)

The [public site repository](https://github.com/alirezakargar/The-Farm-Trainers-site) contains only the static build. Publishing a new version requires updating that repository with the output of `npm run build`. Changes to this private repository do not deploy automatically.

The Farm Trainers is an English-language workspace for managing farms, greenhouses, gardens, and custom growing sites. This release runs in the browser with sample data and simulated operations.

## What you can try

- Open **Tainers** to select a workspace or create one. The central **Users**, **Settings**, **Billing**, and **Reports** pages cover sample roles, assignments, account preferences, invoices, and aggregate metrics.
- Open **Willow Creek Farm** to review irrigation, growing areas, equipment, alerts, and activity logs. Use **Irrigation** to start a simulated run and queue another zone.
- Open **Maps** to switch between satellite and schematic views and toggle map layers. Use **Tainer settings → Map settings** to enter farm coordinates, draw zone boundaries, and place equipment.
- Use **Tainer settings** to update the Tainer photo. Use **Reports & logs** to export activity as CSV.

User assignments, irrigation, and payments are simulated. Data stays in the current browser and is stored separately for each site address. The satellite view requires internet access, and its initial sample location is illustrative.

## Run on Windows

Use Node.js 24 LTS and npm. Double-click **Start-Farm.cmd** and keep its terminal open while using the site. On the first run it installs the project dependencies. The local address is [127.0.0.1:5173](http://127.0.0.1:5173/).

For a manual start, open a terminal in the project folder and run the following commands.

```powershell
npm.cmd ci
npm.cmd run dev
```

To build and preview the static output, run the following commands. The build writes deployable files to `dist/`.

```powershell
npm.cmd run build
npm.cmd run preview
```

See the [Persian setup guide](Guide-FA.html) for step-by-step Windows instructions and the [project log](PROJECT-LOG.md) for approved changes.
