# Solution List

A [Power Platform ToolBox](https://www.powerplatformtoolbox.com) tool that lists all solutions in the connected Dataverse environment and opens them in Power Apps (make.powerapps.com) with one click.

## Features

- Lists all visible solutions with their display name, unique name, version, publisher, type (managed or unmanaged), and last modified date
- Search by name, unique name or publisher
- Filter by managed or unmanaged
- Click a column header to sort by it
- Click a row (or press Enter on it) to open the solution in make.powerapps.com, in the browser profile configured for the connection
- **Open solutions page** opens the environment's Solutions list in Power Apps
- Follows the ToolBox light or dark theme, and reloads when the connection changes

The tool reads the environment ID from Dataverse's `RetrieveCurrentOrganization` function. If that call fails, it opens the solution in the classic solution editor on the org URL instead.

## Development

```bash
npm install
npm run build      # type-checks and builds to dist/
npm run watch      # rebuilds on change
npm run validate   # runs the ToolBox package validator
```

### Load it in the ToolBox

1. Run `npm run build`.
2. In Power Platform ToolBox, open **Settings**, check **Show Debug Menu**, and save.
3. In the sidebar's **Debug** section, click **Browse** under "Load Local Tool", select this folder, and click **Load Tool**.
4. After a rebuild, close the tool tab and reopen it.
