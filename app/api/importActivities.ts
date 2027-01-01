import { activityFeed, prepareActivityFeed } from '../../client/src/inventory/activityFeed.ts'
import { activityFields, activityFromDb } from '../../client/src/inventory/activityRecord.ts'
import { reconcileSourceImport, SourceConflict } from '../../client/src/inventory/recurringImport.ts'
import type { Tables } from '../../client/src/integrations/supabase/types.ts'

import { privateReply as reply, readBody, sessionToken, workspaceAccess, workspaceSupabase } from "./workspaceAccess.ts"

const maxBytes = 128 * 1024

export async function importActivities(request: Request, normalize?: (value: unknown) => unknown) {
  const token = sessionToken(request)
  if (!token) return reply({ error: 'sign_in' }, 401)
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
    return reply({ error: 'json_required' }, 415)
  if (Number(request.headers.get('content-length')) > maxBytes) return reply({ error: 'batch_too_large' }, 413)

  let input: unknown
  try { input = await readBody(request, maxBytes) }
  catch (error) { return reply({ error: error instanceof RangeError ? 'batch_too_large' : 'invalid_json' }, error instanceof RangeError ? 413 : 400) }

  if (normalize) {
    try { input = normalize(input) }
    catch (error) {
      return reply({ error: 'invalid_batch', detail: error instanceof Error ? error.message : 'Invalid meter batch.' }, 400)
    }
  }
  const checked = activityFeed.safeParse(input)
  if (!checked.success) return reply({ error: 'invalid_batch', fields: checked.error.issues.map((issue) => issue.path.join('.')) }, 400)
  const batch = checked.data
  const result = workspaceSupabase(token)
  if (!result) return reply({ error: 'temporarily_unavailable' }, 503)
  try {
    const access = await workspaceAccess(result, batch.organizationId, ['can_view_emissions', 'can_edit_emissions'])
    if ('response' in access) return access.response

    let drafts
    try { ({ drafts } = await prepareActivityFeed(batch)) }
    catch (error) {
      const detail = error instanceof Error ? error.message.replace(/^CSV row (\d+)/, (_, row: string) => 'Record ' + (Number(row) - 1)) : 'Invalid batch.'
      return reply({ error: 'invalid_batch', detail }, 400)
    }

    const filters = new URLSearchParams({
      select: 'id,org_id,reporting_period_start,reporting_period_end,facility_location,notes,activity_data,co2e_kg,status,updated_at,sub_category,source,scope,category,activity_unit,emission_factor,emission_factor_source',
      org_id: 'eq.' + batch.organizationId,
      id: 'in.(' + drafts.map((row) => row.id).join(',') + ')',
    })
    const existing = await result('/rest/v1/emissions_records?' + filters)
    if (!existing.ok) return reply({ error: 'temporarily_unavailable' }, 503)
    const saved = await existing.json() as Tables<'emissions_records'>[]
    const pending = reconcileSourceImport(drafts, saved.map(activityFromDb))

    if (pending.drafts.length) {
      const inserted = await result('/rest/v1/emissions_records', pending.drafts.map((row) => ({
        ...activityFields(row), id: row.id, org_id: batch.organizationId, created_by: access.userId, status: 'draft',
      })))
      if (inserted.status === 409) return reply({ error: 'retry_batch' }, 409)
      if (inserted.status === 401 || inserted.status === 403) return reply({ error: 'workspace_access_required' }, 403)
      if (!inserted.ok) return reply({ error: 'temporarily_unavailable' }, 503)
    }
    return reply({ imported: pending.drafts.length, skipped: pending.skipped }, pending.drafts.length ? 201 : 200)
  } catch (error) {
    if (error instanceof SourceConflict) return reply({ error: 'source_conflict', detail: error.message }, 409)
    return reply({ error: 'temporarily_unavailable' }, 503)
  }
}
