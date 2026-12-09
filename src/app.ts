/// <reference types="@pptb/types" />

interface Solution {
  solutionid: string;
  uniquename: string;
  friendlyname: string;
  version: string;
  ismanaged: boolean;
  modifiedon: string;
  publisher: string;
}

type SortKey = keyof Omit<Solution, "solutionid">;

const MAKER_PORTAL = "https://make.powerapps.com";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const statusEl = $<HTMLDivElement>("status");
const tableEl = $<HTMLTableElement>("table");
const rowsEl = $<HTMLTableSectionElement>("rows");
const countEl = $<HTMLElement>("count");
const envEl = $<HTMLSpanElement>("env");
const searchEl = $<HTMLInputElement>("search");
const filterEl = $<HTMLSelectElement>("filter");
const refreshEl = $<HTMLButtonElement>("refresh");
const openAllEl = $<HTMLButtonElement>("openAll");

let solutions: Solution[] = [];
let environmentId: string | null = null;
let orgUrl = "";
let sortKey: SortKey = "friendlyname";
let sortDir: 1 | -1 = 1;
let loading = false;

// ---------- Data ----------

/**
 * make.powerapps.com URLs need the Power Platform environment ID, which the ToolBox
 * connection does not carry. Dataverse exposes it via RetrieveCurrentOrganization.
 */
async function loadEnvironmentId(): Promise<string | null> {
  try {
    const result = await window.dataverseAPI.execute({
      operationName: "RetrieveCurrentOrganization",
      operationType: "function",
      parameters: { AccessType: "Microsoft.Dynamics.CRM.EndpointAccessType'Default'" },
    });
    const detail = result.Detail as { EnvironmentId?: string } | undefined;
    return detail?.EnvironmentId || null;
  } catch (err) {
    console.warn("Could not resolve environment ID; falling back to the classic solution editor.", err);
    return null;
  }
}

async function loadSolutions(): Promise<Solution[]> {
  const query =
    "solutions?$select=solutionid,uniquename,friendlyname,version,ismanaged,modifiedon" +
    "&$filter=isvisible eq true" +
    "&$expand=publisherid($select=friendlyname)" +
    "&$orderby=friendlyname asc";
  const result = await window.dataverseAPI.queryData(query);
  return result.value.map((r) => ({
    solutionid: String(r.solutionid),
    uniquename: String(r.uniquename ?? ""),
    friendlyname: String(r.friendlyname ?? r.uniquename ?? ""),
    version: String(r.version ?? ""),
    ismanaged: r.ismanaged === true,
    modifiedon: String(r.modifiedon ?? ""),
    publisher: String((r.publisherid as { friendlyname?: string } | null)?.friendlyname ?? ""),
  }));
}

async function load(): Promise<void> {
  if (loading) return;
  loading = true;
  refreshEl.disabled = true;
  setStatus("Loading solutions…");
  tableEl.hidden = true;
  countEl.textContent = "";

  try {
    const connection = await window.toolboxAPI.connections.getActiveConnection();
    if (!connection) {
      envEl.textContent = "";
      solutions = [];
      setStatus("No connection. Connect to a Dataverse environment to see its solutions.");
      return;
    }
    orgUrl = connection.url.replace(/\/+$/, "");
    envEl.textContent = `${connection.name} · ${orgUrl}`;

    const [envId, list] = await Promise.all([loadEnvironmentId(), loadSolutions()]);
    environmentId = envId;
    solutions = list;
    openAllEl.disabled = !environmentId;
    setStatus("");
    render();
  } catch (err) {
    solutions = [];
    setStatus(`Failed to load solutions: ${errorMessage(err)}`, true);
  } finally {
    loading = false;
    refreshEl.disabled = false;
  }
}

// ---------- Opening ----------

function solutionUrl(s: Solution): string {
  if (environmentId) {
    return `${MAKER_PORTAL}/environments/${environmentId}/solutions/${s.solutionid}`;
  }
  // Fallback: classic solution explorer on the org itself.
  return `${orgUrl}/tools/solution/edit.aspx?id=${s.solutionid}`;
}

async function openUrl(url: string): Promise<void> {
  try {
    // Opens in the browser profile configured for the connection, so the right account is used.
    await window.toolboxAPI.utils.openInConnectionBrowser(url);
  } catch (err) {
    console.error(err);
    await window.toolboxAPI.utils.showNotification({
      title: "Could not open Power Apps",
      body: errorMessage(err),
      type: "error",
    });
  }
}

// ---------- Rendering ----------

function visibleSolutions(): Solution[] {
  const term = searchEl.value.trim().toLowerCase();
  const filter = filterEl.value;
  return solutions
    .filter((s) => (filter === "managed" ? s.ismanaged : filter === "unmanaged" ? !s.ismanaged : true))
    .filter(
      (s) =>
        !term ||
        s.friendlyname.toLowerCase().includes(term) ||
        s.uniquename.toLowerCase().includes(term) ||
        s.publisher.toLowerCase().includes(term),
    )
    .sort((a, b) => compare(a[sortKey], b[sortKey]) * sortDir);
}

function compare(a: string | boolean, b: string | boolean): number {
  if (typeof a === "boolean") return Number(a) - Number(b);
  return a.localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

function render(): void {
  const list = visibleSolutions();
  rowsEl.innerHTML = list
    .map(
      (s) => `
      <tr tabindex="0" data-id="${escapeHtml(s.solutionid)}" title="Open ${escapeHtml(s.friendlyname)} in Power Apps">
        <td class="name">${escapeHtml(s.friendlyname)}</td>
        <td class="unique">${escapeHtml(s.uniquename)}</td>
        <td>${escapeHtml(s.version)}</td>
        <td class="muted">${escapeHtml(s.publisher)}</td>
        <td><span class="badge ${s.ismanaged ? "managed" : "unmanaged"}">${s.ismanaged ? "Managed" : "Unmanaged"}</span></td>
        <td class="muted">${escapeHtml(formatDate(s.modifiedon))}</td>
      </tr>`,
    )
    .join("");

  tableEl.hidden = solutions.length === 0;
  if (solutions.length === 0) setStatus("No solutions found in this environment.");
  else if (list.length === 0) setStatus("No solutions match the current search.");
  else setStatus("");

  countEl.textContent = `${list.length} of ${solutions.length} solutions` + (environmentId ? "" : " · environment ID unavailable, opening in classic editor");

  tableEl.querySelectorAll<HTMLTableCellElement>("th[data-sort]").forEach((th) => {
    th.classList.toggle("asc", th.dataset.sort === sortKey && sortDir === 1);
    th.classList.toggle("desc", th.dataset.sort === sortKey && sortDir === -1);
  });
}

function setStatus(text: string, isError = false): void {
  statusEl.textContent = text;
  statusEl.classList.toggle("error", isError);
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "" : d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

async function applyTheme(): Promise<void> {
  try {
    const theme = await window.toolboxAPI.utils.getCurrentTheme();
    document.body.classList.toggle("dark", theme === "dark");
  } catch {
    /* keep default theme */
  }
}

// ---------- Events ----------

function openRow(row: HTMLElement | null): void {
  const s = solutions.find((x) => x.solutionid === row?.dataset.id);
  if (s) void openUrl(solutionUrl(s));
}

rowsEl.addEventListener("click", (e) => openRow((e.target as HTMLElement).closest("tr")));
rowsEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    openRow((e.target as HTMLElement).closest("tr"));
  }
});

tableEl.querySelector("thead")!.addEventListener("click", (e) => {
  const key = (e.target as HTMLElement).closest("th")?.dataset.sort as SortKey | undefined;
  if (!key) return;
  sortDir = key === sortKey ? (sortDir === 1 ? -1 : 1) : 1;
  sortKey = key;
  render();
});

searchEl.addEventListener("input", render);
filterEl.addEventListener("change", render);
refreshEl.addEventListener("click", () => void load());
openAllEl.addEventListener("click", () => {
  if (environmentId) void openUrl(`${MAKER_PORTAL}/environments/${environmentId}/solutions`);
});

window.toolboxAPI.events.on((_event, payload) => {
  if (payload?.event?.startsWith("connection:")) void load();
  if (payload?.event === "settings:updated") void applyTheme();
});

void applyTheme();
void load();
