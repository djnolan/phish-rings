import type { Config, Context } from '@netlify/functions'
import { showResponse } from '../../server/showResponse.ts'

export default (_req: Request, context: Context) => showResponse(context.params.date, process.env.PHISHNET_API_KEY)

export const config: Config = { path: '/api/show/:date', method: 'GET' }
