import { importActivities } from '../../importActivities.ts'

export function POST(request: Request) {
  return importActivities(request)
}
