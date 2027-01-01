import { useState } from "react";
import type { Workspace } from "../useWorkspace";
import { invoke } from "../request";
import { Action } from "../reports/Shared";

type Scene = { id: string; date: string | null; cloud: number | null; url: string };
const utcDate = (daysAgo = 0) => new Date(Date.now() - daysAgo * 86400000).toISOString().slice(0, 10);

export function SatelliteScenes({ w }: { w: Workspace }) {
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [start, setStart] = useState(() => utcDate(14));
  const [end, setEnd] = useState(() => utcDate());
  const [scenes, setScenes] = useState<Scene[]>();

  return (
    <section className="zg-card zg-pad zg-stack">
      <h2>Sentinel-2 scene catalogue</h2>
      <p>Find satellite observations near a site to support an environmental review. The search shares the site coordinates and dates with the public Earth Search catalogue. Cloud cover describes the scene.</p>
      <div className="rp-grid">
        <label className="zg-label">Latitude
          <input type="number" step="any" min={-89} max={89} value={latitude} onChange={(event) => setLatitude(event.target.value)} />
        </label>
        <label className="zg-label">Longitude
          <input type="number" step="any" min={-179.99} max={179.99} value={longitude} onChange={(event) => setLongitude(event.target.value)} />
        </label>
        <label className="zg-label">First observation date
          <input type="date" value={start} onChange={(event) => setStart(event.target.value)} />
        </label>
        <label className="zg-label">Last observation date
          <input type="date" value={end} onChange={(event) => setEnd(event.target.value)} />
        </label>
      </div>
      <div><Action disabled={!latitude.trim() || !longitude.trim() || !start || !end} run={async () => {
        setScenes(undefined);
        const { data, error } = await invoke("satellite-scenes", { body: {
          organizationId: w.id, latitude: Number(latitude), longitude: Number(longitude), start, end,
        } });
        if (error) {
          const message = await error.context.json().catch(() => null);
          throw Error(message?.error || "Could not search the satellite catalogue.");
        }
        setScenes(data.scenes);
      }}>Search Sentinel-2 scenes</Action></div>
      {scenes?.length === 0 && <p role="status">No scenes were found for the selected coordinates and dates.</p>}
      {!!scenes?.length && <div className="zg-scroll">
        <table>
          <caption>Sentinel-2 catalogue matches</caption>
          <thead><tr><th>Scene</th><th>Acquisition date</th><th>Cloud cover</th></tr></thead>
          <tbody>{scenes.map((scene) => (
            <tr key={scene.id}>
              <td><a className="zg-link" href={scene.url} target="_blank" rel="noreferrer">{scene.id}</a></td>
              <td>{scene.date?.slice(0, 10) ?? "Unavailable"}</td>
              <td>{scene.cloud === null ? "Unavailable" : scene.cloud + "%"}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>}
    </section>
  );
}
