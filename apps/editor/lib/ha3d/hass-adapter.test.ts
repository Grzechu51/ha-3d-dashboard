import { describe, expect, test } from 'bun:test'
import { HomeAssistantHassAdapter, type HomeAssistantHassLike } from './hass-adapter'

function hass(
  states: HomeAssistantHassLike['states'],
  calls: unknown[][] = [],
): HomeAssistantHassLike {
  return {
    states,
    callService: async (...args) => {
      calls.push(args)
    },
  }
}

describe('Home Assistant hass adapter', () => {
  test('solar config updates publish with unchanged entities; HA clock subscription survives updates and releases late replies', async () => {
    let callback!: (message: { result?: unknown }) => void
    let resolve!: (unsubscribe: () => void) => void
    let subscriptions = 0
    let releases = 0
    const connection = {
      subscribeMessage: (cb: typeof callback, message: Readonly<Record<string, unknown>>) => {
        subscriptions++
        expect(message).toEqual({ type: 'render_template', template: '{{ now().timestamp() }}' })
        callback = cb
        return new Promise<() => void>((r) => {
          resolve = r
        })
      },
    }
    const config = { latitude: 52, longitude: 21, time_zone: 'Europe/Warsaw' }
    const host = { ...hass({}), config, connection }
    const adapter = new HomeAssistantHassAdapter(host)
    let notifications = 0
    adapter.subscribe(() => {
      notifications++
    })
    callback({ result: '1782043200' })
    expect(adapter.getSolarContext().clock?.epochMs).toBe(1782043200000)
    adapter.updateHass({ ...host, config: { ...config, longitude: 22 } })
    expect(adapter.getSolarContext().config?.longitude).toBe(22)
    expect(notifications).toBe(2)
    expect(subscriptions).toBe(1)
    adapter.disconnect()
    callback({ result: '1782043201' })
    expect(adapter.getSolarContext().clock).toBeUndefined()
    resolve(() => {
      releases++
    })
    await Promise.resolve()
    expect(releases).toBe(1)
  })

  test('denied or invalid HA clock leaves the safe browser-clock fallback available', async () => {
    const adapter = new HomeAssistantHassAdapter({
      ...hass({}),
      connection: {
        subscribeMessage: async (cb) => {
          cb({ result: 'unavailable' })
          throw new Error('denied')
        },
      },
    })
    await Promise.resolve()
    expect(adapter.getSolarContext().clock).toBeUndefined()
    adapter.disconnect()
  })

  test('a late get_states reply cannot overwrite a live OFF or reconnect a disconnected adapter', async () => {
    let reply!: (value: any) => void
    const old = { entity_id: 'light.salon', state: 'on', attributes: {} }
    const adapter = new HomeAssistantHassAdapter({
      states: { 'light.salon': old },
      callService: async () => {},
      callWS: <T>() =>
        new Promise<T>((resolve) => {
          reply = resolve
        }),
    })
    const refresh = adapter.refreshEntities()
    adapter.updateHass(hass({ 'light.salon': { ...old, state: 'off' } }))
    reply([old])
    await refresh
    expect(adapter.getEntity('light.salon')?.state).toBe('off')
    let disconnectedReply!: (value: any) => void
    adapter.updateHass({
      states: {},
      callService: async () => {},
      callWS: <T>() =>
        new Promise<T>((resolve) => {
          disconnectedReply = resolve
        }),
    })
    const pending = adapter.refreshEntities()
    adapter.disconnect()
    disconnectedReply([old])
    await pending
    expect(adapter.listEntities()).toEqual([])
  })

  test('concurrent inventory refreshes keep the newest reply when the older one finishes last', async () => {
    const replies: ((value: any) => void)[] = []
    const adapter = new HomeAssistantHassAdapter({
      states: {},
      callService: async () => {},
      callWS: <T>() => new Promise<T>((resolve) => replies.push(resolve)),
    })
    const older = adapter.refreshEntities()
    const newer = adapter.refreshEntities()
    const entity = { entity_id: 'light.salon', state: 'off', attributes: {} }
    replies[1]!([entity])
    await newer
    replies[0]!([{ ...entity, state: 'on' }])
    await older
    expect(adapter.getEntity('light.salon')?.state).toBe('off')
  })

  test('maps native hass state objects to the transport-independent entity shape', () => {
    const adapter = new HomeAssistantHassAdapter(
      hass({
        'sensor.salon_temperature': {
          entity_id: 'sensor.salon_temperature',
          state: '22.4',
          attributes: {
            friendly_name: 'Salon temperature',
            unit_of_measurement: '°C',
          },
          last_changed: '2026-09-29T09:00:00+00:00',
          last_updated: '2026-09-29T09:01:00+00:00',
        },
      }),
    )

    expect(adapter.getEntity('sensor.salon_temperature')).toEqual({
      entityId: 'sensor.salon_temperature',
      state: '22.4',
      attributes: {
        friendly_name: 'Salon temperature',
        unit_of_measurement: '°C',
      },
      lastChanged: '2026-09-29T09:00:00+00:00',
      lastUpdated: '2026-09-29T09:01:00+00:00',
    })
  })

  test('uses Home Assistant state object identity to publish only changed entities', () => {
    const light = {
      entity_id: 'light.salon',
      state: 'off',
      attributes: {},
    }
    const sensor = {
      entity_id: 'sensor.salon_temperature',
      state: '22',
      attributes: {},
    }
    const adapter = new HomeAssistantHassAdapter(
      hass({
        'light.salon': light,
        'sensor.salon_temperature': sensor,
      }),
    )
    const changes: string[][] = []
    const unsubscribe = adapter.subscribe((ids) => {
      changes.push([...ids].sort())
    })

    const updatedLight = {
      ...light,
      state: 'on',
    }
    adapter.updateHass(
      hass({
        'light.salon': updatedLight,
        'sensor.salon_temperature': sensor,
      }),
    )
    adapter.updateHass(
      hass({
        'light.salon': updatedLight,
        'sensor.salon_temperature': sensor,
      }),
    )

    expect(changes).toEqual([['light.salon']])
    unsubscribe()
  })

  test('publishes entities added by the normal hass lifecycle', () => {
    const light = {
      entity_id: 'light.salon',
      state: 'off',
      attributes: {},
    }
    const helper = {
      entity_id: 'input_number.target',
      state: '22',
      attributes: { min: 10, max: 30, step: 0.5 },
    }
    const adapter = new HomeAssistantHassAdapter(hass({ 'light.salon': light }))
    const changes: string[][] = []
    const unsubscribe = adapter.subscribe((ids) => changes.push([...ids].sort()))

    adapter.updateHass(
      hass({
        'light.salon': light,
        'input_number.target': helper,
      }),
    )

    expect(adapter.getEntity('input_number.target')?.state).toBe('22')
    expect(changes).toEqual([['input_number.target']])
    unsubscribe()
  })

  test('refreshes entity inventory through Home Assistant get_states', async () => {
    const first = {
      entity_id: 'light.salon',
      state: 'off',
      attributes: {},
    }
    const second = {
      entity_id: 'input_boolean.tryb_nocny',
      state: 'on',
      attributes: { friendly_name: 'Tryb nocny' },
    }
    const adapter = new HomeAssistantHassAdapter({
      states: { 'light.salon': first },
      callService: async () => {},
      callWS: async <T>(message: Readonly<Record<string, unknown>>) => {
        expect(message).toEqual({ type: 'get_states' })
        return [first, second] as T
      },
    })
    const changes: string[][] = []
    const unsubscribe = adapter.subscribe((ids) => changes.push([...ids].sort()))

    await adapter.refreshEntities()

    expect(
      adapter
        .listEntities()
        .map((entity) => entity.entityId)
        .sort(),
    ).toEqual(['input_boolean.tryb_nocny', 'light.salon'])
    expect(changes).toEqual([['input_boolean.tryb_nocny']])
    unsubscribe()
  })

  test('forwards service calls with HA entity targets', async () => {
    const calls: unknown[][] = []
    const adapter = new HomeAssistantHassAdapter(hass({}, calls))

    await adapter.callService({
      domain: 'cover',
      service: 'set_cover_position',
      data: { position: 42 },
      target: { entityId: 'cover.salon' },
    })

    expect(calls).toEqual([
      ['cover', 'set_cover_position', { position: 42 }, { entity_id: 'cover.salon' }],
    ])
  })

  test('rejects service calls after disconnect', async () => {
    const adapter = new HomeAssistantHassAdapter(hass({}))
    adapter.disconnect()

    await expect(
      adapter.callService({
        domain: 'light',
        service: 'turn_on',
        target: { entityId: 'light.salon' },
      }),
    ).rejects.toThrow('disconnected')
  })
})
