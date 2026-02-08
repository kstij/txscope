import { defineConfig } from '@motiadev/core'
import endpointPlugin from '@motiadev/plugin-endpoint/plugin'
import logsPlugin from '@motiadev/plugin-logs/plugin'
import observabilityPlugin from '@motiadev/plugin-observability/plugin'
import statesPlugin from '@motiadev/plugin-states/plugin'
import bullmqPlugin from '@motiadev/plugin-bullmq/plugin'

// Parse REDIS_URL if present (e.g. on Render) to set individual env vars
// that the BullMQ plugin expects
if (process.env.REDIS_URL) {
  try {
    const url = new URL(process.env.REDIS_URL)
    process.env.REDIS_HOST = url.hostname
    process.env.REDIS_PORT = url.port
    if (url.password) {
      process.env.REDIS_PASSWORD = url.password
    }
    console.log('Configured Redis from REDIS_URL:', url.hostname)
  } catch (error) {
    console.error('Failed to parse REDIS_URL:', error)
  }
}

export default defineConfig({
  plugins: [observabilityPlugin, statesPlugin, endpointPlugin, logsPlugin, bullmqPlugin],
})
