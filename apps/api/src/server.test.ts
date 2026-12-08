import { describe, it, expect } from 'vitest'
import { buildServer } from './server.js'

describe('API health check', () => {
  it('GET /health returns 200 with ok status', async () => {
    const server = await buildServer()
    const response = await server.inject({ method: 'GET', url: '/health' })
    expect(response.statusCode).toBe(200)
    const body = response.json<{ status: string; service: string }>()
    expect(body.status).toBe('ok')
    expect(body.service).toBe('api')
    await server.close()
  })
})
