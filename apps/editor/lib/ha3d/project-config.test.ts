import { afterEach, describe, expect, test } from 'bun:test'
import { createEntityBinding } from './entity-binding'
import {
  copyEntityBindings,
  getHa3dProjectConfigSnapshot,
  ha3dProjectConfiguration,
  removeAreaStructureMapping,
  removeEntityBinding,
  removeFloorStructureMapping,
  resetHa3dProjectConfig,
  setDashboardLovelaceCard,
  setDashboardMenuMode,
  upsertAreaStructureMapping,
  upsertEntityBinding,
  upsertFloorStructureMapping,
} from './project-config'

afterEach(() => {
  resetHa3dProjectConfig()
})

describe('HA 3D project configuration', () => {
  test('light and pump can use separate switches and replacing the pump leaves the light linked', () => {
    const light = createEntityBinding({
      nodeId: 'item_tank',
      entityId: 'switch.aquarium_light',
      aquariumRole: 'light',
    })
    const pump = createEntityBinding({
      nodeId: 'item_tank',
      entityId: 'switch.aquarium_pump',
      aquariumRole: 'pump',
    })
    upsertEntityBinding(light)
    upsertEntityBinding(pump)
    const next = createEntityBinding({ ...pump, entityId: 'input_boolean.aquarium_pump_test' })
    upsertEntityBinding(next)
    const saved = getHa3dProjectConfigSnapshot()
    ha3dProjectConfiguration.restore(JSON.parse(JSON.stringify(saved)))
    expect(getHa3dProjectConfigSnapshot().bindings).toEqual([light, next])
    removeEntityBinding(next.nodeId, next.domain, undefined, next.aquariumRole)
    expect(getHa3dProjectConfigSnapshot().bindings).toEqual([light])
  })
  test('copies entity IDs and options without replacing existing assignments', () => {
    const binding = createEntityBinding({
      nodeId: 'item_source',
      entityId: 'cover.blind',
      tapAction: 'more-info',
      coverMotion: { axis: 'x', openOffsetMeters: 1.2, durationMs: 1200 },
    })
    upsertEntityBinding(binding)
    copyEntityBindings(new Map([['item_source', 'item_copy']]))
    expect(getHa3dProjectConfigSnapshot().bindings).toContainEqual({
      ...binding,
      nodeId: 'item_copy',
    })
    const replacement = createEntityBinding({ nodeId: 'item_copy', entityId: 'cover.second_blind' })
    upsertEntityBinding(replacement)
    copyEntityBindings(new Map([['item_source', 'item_copy']]))
    expect(getHa3dProjectConfigSnapshot().bindings).toContainEqual(replacement)
  })
  test('persists a changed contact pose and rejects unknown modes or non-contact domains', () => {
    const binding = createEntityBinding({
      nodeId: 'window_test',
      entityId: 'binary_sensor.window',
      windowOpenMode: 'turn',
      windowOpenAngle: 20,
    })
    upsertEntityBinding(binding)
    upsertEntityBinding({ ...binding, windowOpenMode: 'tilt' })
    const saved = ha3dProjectConfiguration.getSnapshot()
    resetHa3dProjectConfig()
    ha3dProjectConfiguration.restore(saved)
    expect(getHa3dProjectConfigSnapshot().bindings[0]).toMatchObject({
      windowOpenMode: 'tilt',
      windowOpenAngle: 20,
    })
    for (const windowOpenMode of ['auto', '', 1, null]) {
      expect(() =>
        ha3dProjectConfiguration.restore({
          version: 1,
          bindings: [{ ...binding, windowOpenMode }],
        }),
      ).toThrow('windowOpenMode')
    }
    expect(() => createEntityBinding({ ...binding, entityId: 'cover.window' })).toThrow()
  })
  test('keeps at most one binding per node and domain', () => {
    upsertEntityBinding(createEntityBinding({ nodeId: 'item_lamp', entityId: 'light.first' }))
    upsertEntityBinding(createEntityBinding({ nodeId: 'item_lamp', entityId: 'light.second' }))
    upsertEntityBinding(
      createEntityBinding({ nodeId: 'item_lamp', entityId: 'sensor.temperature' }),
    )

    expect(getHa3dProjectConfigSnapshot().bindings).toEqual([
      {
        nodeId: 'item_lamp',
        entityId: 'light.second',
        domain: 'light',
        enabled: true,
        tapAction: 'default',
        holdAction: 'default',
      },
      {
        nodeId: 'item_lamp',
        entityId: 'sensor.temperature',
        domain: 'sensor',
        enabled: true,
        tapAction: 'default',
        holdAction: 'default',
      },
    ])
  })

  test('round-trips two switch bindings and replaces or removes one rocker at a time', () => {
    const nodeId = 'item_double'
    const left = createEntityBinding({ nodeId, entityId: 'switch.left', channel: 'left' })
    const right = createEntityBinding({ nodeId, entityId: 'switch.right', channel: 'right' })
    upsertEntityBinding(left)
    upsertEntityBinding(right)
    const saved = ha3dProjectConfiguration.getSnapshot()
    resetHa3dProjectConfig()
    ha3dProjectConfiguration.restore(saved)
    expect(getHa3dProjectConfigSnapshot().bindings).toEqual([left, right])
    const replacement = createEntityBinding({ nodeId, entityId: 'light.other', channel: 'left' })
    upsertEntityBinding(replacement)
    expect(getHa3dProjectConfigSnapshot().bindings).toEqual([replacement, right])
    removeEntityBinding(nodeId, 'switch', 'right')
    expect(getHa3dProjectConfigSnapshot().bindings).toEqual([replacement])
    expect(() =>
      createEntityBinding({ nodeId, entityId: 'cover.invalid', channel: 'left' }),
    ).toThrow('channel')
    expect(() =>
      ha3dProjectConfiguration.restore({ version: 1, bindings: [{ ...left, channel: 'center' }] }),
    ).toThrow('channel')
  })

  test('round-trips through the Pascal presentation configuration seam', () => {
    upsertEntityBinding(createEntityBinding({ nodeId: 'item_lamp', entityId: 'light.salon' }))
    const persisted = ha3dProjectConfiguration.getSnapshot()

    resetHa3dProjectConfig()
    expect(getHa3dProjectConfigSnapshot().bindings).toEqual([])

    ha3dProjectConfiguration.restore(persisted)
    expect(getHa3dProjectConfigSnapshot().bindings).toEqual([
      {
        nodeId: 'item_lamp',
        entityId: 'light.salon',
        domain: 'light',
        enabled: true,
        tapAction: 'default',
        holdAction: 'default',
      },
    ])
  })

  test('persists and updates cover motion configuration', () => {
    const cover = createEntityBinding({
      nodeId: 'item_blind',
      entityId: 'cover.salon',
    })
    upsertEntityBinding(cover)
    upsertEntityBinding({
      ...cover,
      coverMotion: {
        axis: 'z',
        openOffsetMeters: -1.6,
        durationMs: 1400,
      },
    })

    const persisted = ha3dProjectConfiguration.getSnapshot()
    resetHa3dProjectConfig()
    ha3dProjectConfiguration.restore(persisted)

    expect(getHa3dProjectConfigSnapshot().bindings).toEqual([
      {
        nodeId: 'item_blind',
        entityId: 'cover.salon',
        domain: 'cover',
        enabled: true,
        tapAction: 'default',
        holdAction: 'default',
        coverMotion: {
          axis: 'z',
          openOffsetMeters: -1.6,
          durationMs: 1400,
        },
      },
    ])
  })

  test('normalizes legacy bindings without interaction actions', () => {
    ha3dProjectConfiguration.restore({
      version: 1,
      bindings: [
        {
          nodeId: 'legacy_lamp',
          entityId: 'light.legacy',
          domain: 'light',
          enabled: true,
        },
      ],
    })

    expect(getHa3dProjectConfigSnapshot().bindings[0]).toMatchObject({
      nodeId: 'legacy_lamp',
      entityId: 'light.legacy',
      tapAction: 'default',
      holdAction: 'default',
    })
  })

  test('round-trips a changed window angle including zero and rejects malformed settings', () => {
    const binding = createEntityBinding({
      nodeId: 'window_casement',
      entityId: 'binary_sensor.window',
      windowOpenAngle: 30,
    })
    upsertEntityBinding(binding)
    upsertEntityBinding({ ...binding, windowOpenAngle: 0 })
    const persisted = ha3dProjectConfiguration.getSnapshot()
    resetHa3dProjectConfig()
    ha3dProjectConfiguration.restore(persisted)
    expect(getHa3dProjectConfigSnapshot().bindings[0]?.windowOpenAngle).toBe(0)
    for (const angle of [-1, 91, 30.5, '30']) {
      expect(() =>
        ha3dProjectConfiguration.restore({
          version: 1,
          bindings: [{ ...binding, windowOpenAngle: angle }],
        }),
      ).toThrow('windowOpenAngle')
    }
  })

  test('loads legacy project config with empty structure mappings', () => {
    ha3dProjectConfiguration.restore({
      version: 1,
      bindings: [],
    })

    expect(getHa3dProjectConfigSnapshot().structureMappings).toEqual({
      floors: [],
      areas: [],
    })
  })

  test('loads legacy project config with automatic dashboard menu', () => {
    ha3dProjectConfiguration.restore({
      version: 1,
      bindings: [],
    })

    expect(getHa3dProjectConfigSnapshot().dashboardMenu).toEqual({
      mode: 'auto',
      lovelaceCard: { type: 'vertical-stack', cards: [] },
    })
  })

  test('migrates legacy HA3D tile config to native HA Tile cards', () => {
    ha3dProjectConfiguration.restore({
      version: 1,
      bindings: [],
      dashboardMenu: {
        mode: 'custom',
        items: [
          { entityId: 'light.salon', span: 1 },
          { entityId: 'sensor.temperature', span: 2 },
        ],
      },
    })

    expect(getHa3dProjectConfigSnapshot().dashboardMenu).toEqual({
      mode: 'lovelace',
      lovelaceCard: {
        type: 'vertical-stack',
        cards: [
          { type: 'tile', entity: 'light.salon' },
          { type: 'tile', entity: 'sensor.temperature' },
        ],
      },
    })
  })

  test('seeds editable HA cards from automatic bound entities', () => {
    upsertEntityBinding(createEntityBinding({ nodeId: 'lamp', entityId: 'light.salon' }))
    upsertEntityBinding(createEntityBinding({ nodeId: 'co2', entityId: 'sensor.co2' }))

    setDashboardMenuMode('lovelace')

    expect(getHa3dProjectConfigSnapshot().dashboardMenu).toEqual({
      mode: 'lovelace',
      lovelaceCard: {
        type: 'vertical-stack',
        cards: [
          { type: 'tile', entity: 'sensor.co2' },
          { type: 'tile', entity: 'light.salon' },
        ],
      },
    })
  })

  test('switches between automatic tiles and a saved HA card tree', () => {
    setDashboardLovelaceCard({
      type: 'custom:mushroom-light-card',
      entity: 'light.cct',
      show_brightness_control: true,
    })
    setDashboardMenuMode('auto')

    expect(getHa3dProjectConfigSnapshot().dashboardMenu).toEqual({
      mode: 'auto',
      lovelaceCard: {
        type: 'custom:mushroom-light-card',
        entity: 'light.cct',
        show_brightness_control: true,
      },
    })

    setDashboardMenuMode('lovelace')
    expect(getHa3dProjectConfigSnapshot().dashboardMenu.mode).toBe('lovelace')
  })

  test('persists a native Lovelace dashboard Menu card tree', () => {
    setDashboardLovelaceCard({
      type: 'vertical-stack',
      cards: [
        {
          type: 'custom:mushroom-light-card',
          entity: 'light.cct',
          show_brightness_control: true,
        },
      ],
    })

    const persisted = ha3dProjectConfiguration.getSnapshot()
    resetHa3dProjectConfig()
    ha3dProjectConfiguration.restore(persisted)

    expect(getHa3dProjectConfigSnapshot().dashboardMenu).toMatchObject({
      mode: 'lovelace',
      lovelaceCard: {
        type: 'vertical-stack',
        cards: [
          {
            type: 'custom:mushroom-light-card',
            entity: 'light.cct',
            show_brightness_control: true,
          },
        ],
      },
    })
  })

  test('round-trips manual Home Assistant structure mappings', () => {
    upsertFloorStructureMapping('ground', 'level_ground')
    upsertAreaStructureMapping('living', 'zone_living')

    const persisted = ha3dProjectConfiguration.getSnapshot()
    resetHa3dProjectConfig()
    ha3dProjectConfiguration.restore(persisted)

    expect(getHa3dProjectConfigSnapshot().structureMappings).toEqual({
      floors: [{ floorId: 'ground', levelNodeId: 'level_ground' }],
      areas: [{ areaId: 'living', zoneNodeId: 'zone_living' }],
    })
  })

  test('does not publish a redundant structure mapping update', () => {
    upsertFloorStructureMapping('ground', 'level_ground')
    const before = getHa3dProjectConfigSnapshot()

    upsertFloorStructureMapping('ground', 'level_ground')

    expect(getHa3dProjectConfigSnapshot()).toBe(before)
  })

  test('keeps structure mappings one-to-one and removable', () => {
    upsertFloorStructureMapping('ground', 'level_shared')
    upsertFloorStructureMapping('upper', 'level_shared')
    upsertAreaStructureMapping('living', 'zone_shared')
    upsertAreaStructureMapping('kitchen', 'zone_shared')

    expect(getHa3dProjectConfigSnapshot().structureMappings).toEqual({
      floors: [{ floorId: 'upper', levelNodeId: 'level_shared' }],
      areas: [{ areaId: 'kitchen', zoneNodeId: 'zone_shared' }],
    })

    removeFloorStructureMapping('upper')
    removeAreaStructureMapping('kitchen')
    expect(getHa3dProjectConfigSnapshot().structureMappings).toEqual({
      floors: [],
      areas: [],
    })
  })

  test('rejects duplicate persisted structure mapping targets', () => {
    expect(() =>
      ha3dProjectConfiguration.restore({
        version: 1,
        bindings: [],
        structureMappings: {
          floors: [
            { floorId: 'ground', levelNodeId: 'level_shared' },
            { floorId: 'upper', levelNodeId: 'level_shared' },
          ],
          areas: [],
        },
      }),
    ).toThrow('floor mappings must be one-to-one')
  })

  test('rejects corrupted persisted data instead of partially restoring it', () => {
    expect(() =>
      ha3dProjectConfiguration.restore({
        version: 1,
        bindings: [
          {
            nodeId: 'item_lamp',
            entityId: 'light.salon',
            domain: 'cover',
            enabled: true,
            tapAction: 'default',
            holdAction: 'default',
          },
        ],
      }),
    ).toThrow()

    expect(getHa3dProjectConfigSnapshot().bindings).toEqual([])
  })

  test('removes one domain without touching other bindings on the node', () => {
    upsertEntityBinding(createEntityBinding({ nodeId: 'item_lamp', entityId: 'light.salon' }))
    upsertEntityBinding(
      createEntityBinding({ nodeId: 'item_lamp', entityId: 'sensor.temperature' }),
    )

    removeEntityBinding('item_lamp', 'light')

    expect(getHa3dProjectConfigSnapshot().bindings.map((binding) => binding.domain)).toEqual([
      'sensor',
    ])
  })
})
