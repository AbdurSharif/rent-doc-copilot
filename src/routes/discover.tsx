import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { Notice, GeographyExplanation } from "@/components/safety/Notice";
import { Input } from "@/components/ui/input";
import { useMemo, useState } from "react";
import { MapPin, ExternalLink } from "lucide-react";

export const Route = createFileRoute("/discover")({
  head: () => ({ meta: [{ title: "Discover LIHTC properties — RealDoor" }, { name: "description", content: "Teaching subset of HUD LIHTC records. Not a complete inventory. No vacancy or acceptance information." }]}),
  component: DiscoverPage,
});

/** Small illustrative teaching subset. Real project loads from lihtc_boston_metro_subset.csv. */
const PROPERTIES = [
  { hud_id: "MAA20180001", project_name: "Elm Court Apartments", city: "Cambridge", state: "MA", zip: "02139", total_units: 44, li_units: 40, geocode_precision: "R", flags: [], source_url: "https://lihtc.huduser.gov/" },
  { hud_id: "MAA20170123", project_name: "Beacon Street Residences", city: "Boston", state: "MA", zip: "02116", total_units: 82, li_units: 76, geocode_precision: "4", flags: [], source_url: "https://lihtc.huduser.gov/" },
  { hud_id: "MAA20150087", project_name: "Quincy Bay Commons", city: "Quincy", state: "MA", zip: "02170", total_units: 60, li_units: 55, geocode_precision: "9", flags: ["LOWER_GEOCODE_PRECISION"], source_url: "https://lihtc.huduser.gov/" },
  { hud_id: "MAA20160222", project_name: "Somerville Green", city: "Somerville", state: "MA", zip: "02143", total_units: 30, li_units: 30, geocode_precision: "R", flags: [], source_url: "https://lihtc.huduser.gov/" },
  { hud_id: "MAA19980045", project_name: "Historic Brookline Lofts", city: "Brookline", state: "MA", zip: "02445", total_units: 24, li_units: null as number | null, geocode_precision: "R", flags: ["LI_UNITS_MISSING"], source_url: "https://lihtc.huduser.gov/" },
  { hud_id: "MAA88880001", project_name: "Newton Village", city: "Newton", state: "MA", zip: "02458", total_units: 18, li_units: 18, geocode_precision: "R", flags: ["YR_PIS_OUT_OF_EXPECTED_RANGE"], source_url: "https://lihtc.huduser.gov/" },
];

function DiscoverPage() {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"alpha" | "city" | "total" | "li">("alpha");
  const filtered = useMemo(() => {
    const lc = q.toLowerCase();
    const rows = PROPERTIES.filter((p) =>
      !lc || p.project_name.toLowerCase().includes(lc) || p.city.toLowerCase().includes(lc) || p.zip.includes(lc)
    );
    switch (sort) {
      case "city": return rows.sort((a, b) => a.city.localeCompare(b.city));
      case "total": return rows.sort((a, b) => (b.total_units ?? 0) - (a.total_units ?? 0));
      case "li": return rows.sort((a, b) => (b.li_units ?? 0) - (a.li_units ?? 0));
      default: return rows.sort((a, b) => a.project_name.localeCompare(b.project_name));
    }
  }, [q, sort]);

  return (
    <AppShell>
      <div className="space-y-4">
        <h1 className="text-3xl font-serif">Discover LIHTC properties</h1>
        <Notice tone="warn" title="Teaching subset of public project records">
          This is a teaching subset of public project records. It is not a complete metro inventory and does not provide current vacancies, rents, open waitlists, application criteria, or acceptance status.
        </Notice>
        <GeographyExplanation />
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-56">
            <label htmlFor="q" className="text-xs uppercase tracking-widest text-muted-foreground">Filter by name, city, ZIP</label>
            <Input id="q" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div>
            <label htmlFor="sort" className="text-xs uppercase tracking-widest text-muted-foreground">Sort</label>
            <select id="sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="block h-9 rounded-md border border-input bg-background px-3 text-sm">
              <option value="alpha">Alphabetical</option>
              <option value="city">City</option>
              <option value="total">Total units</option>
              <option value="li">Low-income units</option>
            </select>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">Sorting by likelihood of acceptance, applicant fit, protected characteristics, demographic proxies, landlord revenue, or approval probability is not offered.</p>

        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => (
            <article key={p.hud_id} className="paper-card p-4">
              <div className="text-xs text-muted-foreground">{p.hud_id}</div>
              <h3 className="font-serif text-base mt-0.5">{p.project_name}</h3>
              <div className="text-sm mt-1 inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" aria-hidden />
                {p.city}, {p.state} {p.zip}
              </div>
              <dl className="mt-2 text-xs grid grid-cols-2 gap-1">
                <dt className="text-muted-foreground">Total units</dt><dd>{p.total_units ?? "—"}</dd>
                <dt className="text-muted-foreground">LI units</dt><dd>{p.li_units ?? "—"}</dd>
                <dt className="text-muted-foreground">Geocode</dt>
                <dd>{p.geocode_precision === "R" || p.geocode_precision === "4" ? `${p.geocode_precision} · exact` : `${p.geocode_precision} · approximate`}</dd>
              </dl>
              {p.flags.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-1">{p.flags.map((f) => <li key={f} className="text-[10px] uppercase tracking-widest border border-warn bg-warn/20 rounded px-1.5 py-0.5">{f}</li>)}</ul>
              )}
              <div className="text-xs mt-3 text-muted-foreground">Current availability: <strong>Unknown</strong></div>
              <a className="text-xs underline inline-flex items-center gap-1 mt-1" href={p.source_url} target="_blank" rel="noreferrer">Source <ExternalLink className="h-3 w-3" aria-hidden /></a>
            </article>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">A blank automated-warning field does not guarantee the record is accurate. Values such as year 8888 are surfaced as-is with a warning, never silently corrected.</p>
      </div>
    </AppShell>
  );
}
