import { edge } from '../edge'
export function POST(request: Request) {
  return edge(request, 'business-billing')
}
