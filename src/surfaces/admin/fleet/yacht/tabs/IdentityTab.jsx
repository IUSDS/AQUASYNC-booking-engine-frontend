import { Field, Input, Select } from '../../../../../ui/Field'
import { TIMEZONES } from '../../../../../domain/yachts'
import { categoriesInOrder, choosable, isArchived, isTimeZone, otherIds, resolveFleet } from '../../../../../domain/fleetSetup'
import { CheckList } from '../../../../../ui/CheckList'
import { zoneLabel } from '../../../../../domain/time'
import { FieldGroup } from '../../../../../ui/FormPanel'

/**
 * Identity (Screen 4): name, category, fleet, hull ID, registration, and where
 * it sails from — region, home marina and time zone. Each place falls back to
 * the fleet's, or the zone to the region's, and says so, so leaving one on the
 * default is a decision rather than an omission (PRD §4 Principle 3).
 *
 * A value of the yacht's own can be changed but not taken away again — the
 * API keeps it once set — so "the fleet's" is only offered while it has none.
 *
 * Besides its home, a yacht can operate in other regions and depart from
 * other marinas (November 2026) — one hull serving several locations without
 * a second record. Where it is on a given day is still the schedule's job.
 *
 * @param {import('./types').TabProps<ReturnType<typeof import('./forms').identityDraft>>} props
 */
export function IdentityTab({ state, record, draft, setDraft }) {
  const set = (/** @type {Partial<typeof draft>} */ patch) => setDraft({ ...draft, ...patch })
  const fleets = choosable(state.fleets, draft.fleetId)
  const categories = choosable(categoriesInOrder(state.yachtCategories), draft.categoryId)
  const regions = choosable(state.regions, record.regionId)
  const marinas = choosable(state.marinas, record.homeMarinaId)
  const fleetRecord = state.fleets.find((f) => f.id === draft.fleetId)
  const fleet = fleetRecord ? resolveFleet(fleetRecord, state) : null
  const region = state.regions.find((r) => r.id === (draft.regionId || fleet?.regionId))
  const regionZone = region?.timezone && isTimeZone(region.timezone) ? region.timezone : state.workspace.timezone
  const zones = draft.timezoneOverride && !TIMEZONES.includes(draft.timezoneOverride) ? [draft.timezoneOverride, ...TIMEZONES] : TIMEZONES
  const now = state.workspace.now
  const regionName = (/** @type {string | null} */ id) => state.regions.find((r) => r.id === id)?.name

  return (
    <>
      <FieldGroup title="The yacht">
        <Field label="Yacht name" required>
          <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" />
        </Field>
        <Field label="Category" required hint="Decides which experiences it can be offered for.">
          <Select value={draft.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
            <option value="">Choose…</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Fleet" required hint={fleet?.regionName ? `Region: ${fleet.regionName}` : undefined}>
          <Select value={draft.fleetId} onChange={(e) => set({ fleetId: e.target.value })}>
            {!draft.fleetId && <option value="">Choose…</option>}
            {fleets.map((f) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </Select>
        </Field>
      </FieldGroup>

      <FieldGroup title="Papers">
        <Field label="Hull ID" hint="The 12-character HIN on the transom. Needed to publish.">
          <Input
            value={draft.hullId}
            onChange={(e) => set({ hullId: e.target.value.toUpperCase() })}
            maxLength={17}
            autoComplete="off"
            spellCheck={false}
            className="font-mono tracking-[0.5px]"
          />
        </Field>
        <Field label="Registration number">
          <Input value={draft.registration} onChange={(e) => set({ registration: e.target.value.toUpperCase() })} maxLength={64} autoComplete="off" spellCheck={false} />
        </Field>
        <Field label="Slug" hint="How links to it on the booking site name it — lower-case letters, numbers and hyphens.">
          <Input value={draft.slug} onChange={(e) => set({ slug: e.target.value })} placeholder="e.g. sea-breeze" autoComplete="off" spellCheck={false} className="font-mono text-[13px]" />
        </Field>
      </FieldGroup>

      <FieldGroup title="Where it sails from" sub="Leave these on the fleet’s unless this yacht is different. Once it has its own, it keeps one.">
        <Field label="Region" hint="Its time zone comes from here, and the sunset point if its marina has none.">
          <Select value={draft.regionId} onChange={(e) => set({ regionId: e.target.value })}>
            {!record.regionId && <option value="">The fleet’s{fleet?.regionName ? ` · ${fleet.regionName}` : ''}</option>}
            {regions.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Home marina" hint="Sunset-anchored trips are worked out for its position.">
          <Select value={draft.homeMarinaId} onChange={(e) => set({ homeMarinaId: e.target.value })}>
            {!record.homeMarinaId && <option value="">The fleet’s{fleet?.marinaName ? ` · ${fleet.marinaName}` : ''}</option>}
            {marinas.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
                {regionName(m.regionId) ? ` · ${regionName(m.regionId)}` : ''}
              </option>
            ))}
          </Select>
        </Field>
        <CheckList
          legend="Also operates in"
          options={choosable(state.regions, record.otherRegionIds ?? [])
            .filter((r) => r.id !== (draft.regionId || fleet?.regionId))
            .map((r) => ({ id: r.id, label: r.name, sub: isArchived(r) ? 'Archived' : undefined }))}
          value={otherIds(draft.regionId || fleet?.regionId || null, draft.otherRegionIds)}
          onChange={(next) => set({ otherRegionIds: next })}
          empty="There’s only one region. Add others in Fleet setup."
          hint={`It shows up when staff look for yachts in any of these, and resources kept for them can go aboard. ${fleet?.otherRegionNames.length ? `Its fleet also operates in ${fleet.otherRegionNames.join(', ')}.` : ''}`}
        />
        <CheckList
          legend="Also departs from"
          options={choosable(state.marinas, record.otherMarinaIds ?? [])
            .filter((m) => m.id !== (draft.homeMarinaId || fleet?.homeMarinaId))
            .map((m) => ({ id: m.id, label: m.name, sub: [regionName(m.regionId), isArchived(m) ? 'Archived' : ''].filter(Boolean).join(' · ') || undefined }))}
          value={otherIds(draft.homeMarinaId || fleet?.homeMarinaId || null, draft.otherMarinaIds)}
          onChange={(next) => set({ otherMarinaIds: next })}
          empty="There’s only one marina. Add others in Fleet setup."
          hint="Departure points besides its home marina. It still sails from one place at a time — the schedule decides where."
        />
        <Field label="Time zone" hint="Every departure time for this yacht is shown in this zone, with its label.">
          <Select value={draft.timezoneOverride} onChange={(e) => set({ timezoneOverride: e.target.value })}>
            {!record.timezoneOverride && (
              <option value="">
                The region’s · {regionZone} ({zoneLabel(now, regionZone)})
              </option>
            )}
            {zones.map((z) => (
              <option key={z} value={z}>
                {z}
                {isTimeZone(z) ? ` (${zoneLabel(now, z)})` : ''}
              </option>
            ))}
          </Select>
        </Field>
      </FieldGroup>
    </>
  )
}
