// The settings shared by all agendas: public holidays, school holidays, the outdoor sensor
// and what non-admin users may do. Shown on their own and at the end of an agenda's settings.

const V = new URL(import.meta.url).search;
const { esc, friendlyName } = await import(`./agenda-lib.js${V}`);
const { outdoorOptions } = await import(`./agenda-preheat.js${V}`);

const regionName = (code, lang) => {
  try {
    return new Intl.DisplayNames([lang], { type: "region" }).of(code) || code;
  } catch (_e) {
    return code;
  }
};

/** The settings shared by all agendas, in `sec`; save() writes them if they changed. */
export function sharedFields(sec, { hass, T, shared, ws }) {
  const hol = {
    country: shared?.configured || null,
    subdiv: shared?.subdiv || null,
    school: shared?.school_calendar || null,
    outdoor: shared?.outdoor_sensor || null,
    allow: Boolean(shared?.allow_users),
    away: Boolean(shared?.allow_absence),
    options: null,
  };
  const values = () => JSON.stringify([hol.country, hol.subdiv, hol.school, hol.outdoor, hol.allow, hol.away]);
  const initial = values();
  const render = async () => {
    const lang = T._lang;
    const haCountry = shared?.ha_country;
    const country = hol.country || haCountry;
    if (!hol.options || hol.options.for !== country) {
      try {
        const res = await ws({ type: "agenda/holidays/options", country: country || null });
        hol.options = { ...res, for: country };
      } catch (_e) {
        hol.options = { countries: [], subdivisions: [], for: country };
      }
    }
    const { countries, subdivisions } = hol.options;
    const named = countries.map((c) => [c, regionName(c, lang)]).sort((a, b) => a[1].localeCompare(b[1], lang));
    sec.innerHTML = `<div class="row">
        <label class="fld sm"><span>${esc(T.country)}</span><select class="inp" data-country>
          <option value="">${esc(haCountry ? T.ha_country(regionName(haCountry, lang)) : T.no_ha_country)}</option>
          ${named.map(([c, n]) => `<option value="${esc(c)}" ${hol.country === c ? "selected" : ""}>${esc(n)}</option>`).join("")}
        </select></label>
        ${
          subdivisions.length
            ? `<label class="fld sm"><span>${esc(T.subdivision)}</span><select class="inp" data-subdiv>
          <option value="">${esc(T.whole_country)}</option>
          ${subdivisions.map((d) => `<option value="${esc(d.code)}" ${hol.subdiv === d.code ? "selected" : ""}>${esc(d.names.length ? `${d.names[d.names.length - 1]} (${d.code})` : d.code)}</option>`).join("")}
        </select></label>`
            : ""
        }
      </div>
      <label class="fld"><span>${esc(T.school_calendar)}</span><select class="inp" data-school>
        <option value="">${esc(T.none)}</option>
        ${Object.values(hass.states)
          .filter((x) => x.entity_id.startsWith("calendar."))
          .sort((a, b) => friendlyName(hass, a.entity_id).localeCompare(friendlyName(hass, b.entity_id)))
          .map(
            (c) =>
              `<option value="${esc(c.entity_id)}" ${hol.school === c.entity_id ? "selected" : ""}>${esc(friendlyName(hass, c.entity_id))}</option>`,
          )
          .join("")}
      </select></label>
      <p class="hint">${esc(T.school_calendar_hint)}</p>
      <label class="fld"><span>${esc(T.outdoor_sensor)}</span><select class="inp" data-outdoor>${outdoorOptions(hass, hol.outdoor, T)}</select></label>
      <p class="hint">${esc(T.outdoor_sensor_hint)}</p>
      <label class="tgl"><input type="checkbox" data-allow ${hol.allow ? "checked" : ""}><span></span>${esc(T.allow_users)}</label>
      <label class="tgl"><input type="checkbox" data-allow-away ${hol.away ? "checked" : ""}><span></span>${esc(T.allow_absence)}</label>`;
    sec.querySelector("[data-allow]").addEventListener("change", (x) => (hol.allow = x.target.checked));
    sec.querySelector("[data-allow-away]").addEventListener("change", (x) => (hol.away = x.target.checked));
    sec.querySelector("[data-school]").addEventListener("change", (x) => (hol.school = x.target.value || null));
    sec.querySelector("[data-outdoor]").addEventListener("change", (x) => (hol.outdoor = x.target.value || null));
    sec.querySelector("[data-country]").addEventListener("change", (x) => {
      hol.country = x.target.value || null;
      hol.subdiv = null;
      render();
    });
    sec.querySelector("[data-subdiv]")?.addEventListener("change", (x) => (hol.subdiv = x.target.value || null));
  };
  render();
  return {
    async save() {
      if (values() === initial) return;
      await ws({
        type: "agenda/shared/save",
        country: hol.country,
        subdiv: hol.subdiv,
        school_calendar: hol.school,
        outdoor_sensor: hol.outdoor,
        allow_users: hol.allow,
        allow_absence: hol.away,
      });
    },
  };
}
