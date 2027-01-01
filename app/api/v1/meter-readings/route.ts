import { importActivities } from '../../importActivities.ts'
import { meterActivityBatch } from '../../../../client/src/inventory/meterFeed.ts'

export function POST(request: Request) {
  return importActivities(request, meterActivityBatch)
}
