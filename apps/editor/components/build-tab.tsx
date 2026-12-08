'use client'

import { RoofType as RoofTypeSchema, useRegistryVersion } from '@pascal-app/core'
import {
  MaterialPaintPanel,
  TerrainSculptPanel,
  ToolOptionsPanel,
  triggerSFX,
  useEditor,
  useFloorplanMode,
} from '@pascal-app/editor'
import { useLiquidLineToolOptions } from '@pascal-app/nodes'
import Image from 'next/image'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/toolbar-tooltip'
import {
  activateBuildTool,
  activateModularCabinetTool,
  activatePaintMode,
  activateRoofFeatureTool,
  activateRoofType,
  activateTerrainSculptMode,
  BASE_BUILD_TYPES,
  type BuildType,
  collectBuildTypes,
  collectRoofFeatures,
  MEP_ITEMS,
  MEP_TOOL_KINDS,
  type MepItem,
  MODULAR_CABINET_ICON,
} from '@/lib/build-palette'
import { getActiveRoofFeatureId, ROOF_TYPE_OPTIONS } from '@/lib/build-tab-state'
import { BUILD_SURFACES } from '@/lib/ha3d/build-surfaces'
import { cn } from '@/lib/utils'

const subscribeToClientMount = () => () => {}

const BUILD_GROUPS = [
  { id: 'structure', label: 'Structure', iconSrc: '/icons/wall.webp' },
  { id: 'openings', label: 'Openings', iconSrc: '/icons/window.webp' },
  { id: 'outdoor', label: 'Outdoor', iconSrc: '/icons/tree.webp' },
  { id: 'systems', label: 'Systems', iconSrc: '/icons/HVAC.webp' },
  { id: 'finishes', label: 'Finishes', iconSrc: '/icons/paint.webp' },
] as const

type BuildGroup = (typeof BUILD_GROUPS)[number]['id']

function buildGroup(id: string): BuildGroup {
  if (['window', 'door', 'stair', 'elevator'].includes(id)) return 'openings'
  if (['terrain', 'fence', 'zone', 'site-boundary', 'paving'].includes(id)) return 'outdoor'
  if (id === 'mep') return 'systems'
  if (id === 'painting') return 'finishes'
  return 'structure'
}

const OUTDOOR_BUILD_TYPES: BuildType[] = [
  { id: 'paving', label: 'Paving & paths', iconSrc: BUILD_SURFACES[0]!.iconSrc },
  { id: 'site-boundary', label: 'Plot boundary', iconSrc: '/icons/site-flag.webp' },
]

function BuildTile({
  active,
  iconSrc,
  label,
  onClick,
  swatch = false,
}: {
  active: boolean
  iconSrc: string
  label: string
  onClick: () => void
  swatch?: boolean
}) {
  return (
    <button
      aria-pressed={active}
      className={cn(
        'group flex min-w-0 flex-col gap-1.5 rounded-xl border p-1.5 text-left text-xs transition-colors focus-visible:ring-2 focus-visible:ring-ring',
        active
          ? 'border-primary/60 bg-primary/10 text-foreground'
          : 'border-border/60 bg-muted/25 text-muted-foreground hover:bg-sidebar-accent hover:text-foreground',
      )}
      onClick={() => {
        triggerSFX('sfx:menu-click')
        onClick()
      }}
      type="button"
    >
      <span className="flex h-[3.5rem] w-full items-center justify-center overflow-hidden rounded-lg bg-background/50">
        <Image
          alt=""
          className={swatch ? 'size-full object-cover' : 'size-14 object-contain'}
          height={56}
          src={iconSrc}
          width={88}
        />
      </span>
      <span className="break-words px-0.5 pb-0.5 font-medium leading-tight">{label}</span>
    </button>
  )
}

const WINDOW_PLACEMENT_PRESETS = [
  { label: 'Fixed', value: 'fixed' },
  { label: 'Sliding', value: 'sliding' },
  { label: 'Casement', value: 'casement' },
  { label: 'Awning', value: 'awning' },
  { label: 'Hopper', value: 'hopper' },
  { label: 'Single Hung', value: 'single-hung' },
  { label: 'Double Hung', value: 'double-hung' },
  { label: 'Bay', value: 'bay' },
  { label: 'Bow', value: 'bow' },
  { label: 'Louvered', value: 'louvered' },
] as const

const STAIR_PLACEMENT_PRESETS = [
  { label: 'Straight', value: 'straight' },
  { label: 'Curved', value: 'curved' },
  { label: 'Spiral', value: 'spiral' },
] as const

function WindowPresetIcon({ type }: { type: (typeof WINDOW_PLACEMENT_PRESETS)[number]['value'] }) {
  const splitHorizontal = type === 'single-hung' || type === 'double-hung'
  const splitVertical = type === 'sliding'
  const angled = type === 'casement' || type === 'awning' || type === 'hopper'
  const projected = type === 'bay' || type === 'bow'

  return (
    <svg aria-hidden className="h-14 w-[4.5rem]" viewBox="0 0 40 32">
      <rect
        fill="currentColor"
        fillOpacity=".08"
        height="25"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.6"
        width="32"
        x="4"
        y="3.5"
      />
      {splitVertical ? (
        <path
          d="M20 5v22M9 16h8l-2-2m2 2-2 2m10-2h6l-2-2m2 2-2 2"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
        />
      ) : null}
      {splitHorizontal ? (
        <line stroke="currentColor" strokeWidth="1.4" x1="5" x2="35" y1="16" y2="16" />
      ) : null}
      {splitHorizontal ? (
        <>
          {type === 'double-hung' && (
            <path d="M20 8v5l-2-2m2 2 2-2" fill="none" stroke="currentColor" strokeWidth="1.3" />
          )}
          <path d="M20 24v-5l-2 2m2-2 2 2" fill="none" stroke="currentColor" strokeWidth="1.3" />
        </>
      ) : null}
      {angled ? (
        <path
          d={
            type === 'awning'
              ? 'M6 6l14 20L34 6'
              : type === 'hopper'
                ? 'M6 26L20 6l14 20'
                : 'M6 6l27 10L6 26'
          }
          fill="none"
          stroke="currentColor"
          strokeDasharray="2 1"
          strokeWidth="1.6"
        />
      ) : null}
      {projected ? (
        <path
          d={
            type === 'bay'
              ? 'M5 22l9-13h12l9 13M14 9v13m12-13v13'
              : 'M5 22C9 5 31 5 35 22M13 11l3 11m11-11-3 11'
          }
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
        />
      ) : null}
      {type === 'louvered'
        ? [9, 13, 17, 21].map((y) => (
            <line
              key={y}
              stroke="currentColor"
              strokeWidth="1.2"
              x1="9"
              x2="31"
              y1={y}
              y2={y - 2}
            />
          ))
        : null}
      {type === 'fixed' ? (
        <path d="M7 7l26 18M33 7L7 25" opacity=".55" stroke="currentColor" strokeWidth="1" />
      ) : null}
    </svg>
  )
}

function DoorPresetIcon({ type }: { type: (typeof DOOR_PLACEMENT_PRESETS)[number]['value'] }) {
  const doubleLeaf = type === 'double' || type === 'french' || type === 'sliding'
  return (
    <svg aria-hidden className="h-8 w-10" viewBox="0 0 40 32">
      <rect
        fill="none"
        height="27"
        rx="1"
        stroke="currentColor"
        strokeWidth="1.6"
        width="22"
        x="9"
        y="2.5"
      />
      {doubleLeaf ? (
        <line stroke="currentColor" strokeWidth="1.3" x1="20" x2="20" y1="3.5" y2="28.5" />
      ) : null}
      {type === 'hinged' || type === 'double' || type === 'french' ? (
        <path
          d="M10 29A19 19 0 0 1 29 10"
          fill="none"
          opacity=".7"
          stroke="currentColor"
          strokeWidth="1.1"
        />
      ) : null}
      {type === 'sliding' || type === 'pocket' || type === 'barn' ? (
        <path d="M7 16h26m-4-3 4 3-4 3" fill="none" stroke="currentColor" strokeWidth="1.2" />
      ) : null}
      {type === 'folding' ? (
        <path
          d="M10 4l5 12-5 12m5-24 5 12-5 12m5-24 5 12-5 12m5-24 5 12-5 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
        />
      ) : null}
      {type.startsWith('garage-')
        ? [8, 13, 18, 23].map((y) => (
            <line key={y} stroke="currentColor" strokeWidth="1.1" x1="10" x2="30" y1={y} y2={y} />
          ))
        : null}
    </svg>
  )
}

function StairPresetIcon({ type }: { type: (typeof STAIR_PLACEMENT_PRESETS)[number]['value'] }) {
  if (type === 'spiral') {
    return (
      <svg aria-hidden className="h-8 w-10" viewBox="0 0 40 32">
        <path
          d="M20 16c0-6 10-6 10 0 0 9-16 11-21 3-5-9 7-18 18-14"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <circle cx="20" cy="16" fill="currentColor" r="1.5" />
      </svg>
    )
  }
  if (type === 'curved') {
    return (
      <svg aria-hidden className="h-8 w-10" viewBox="0 0 40 32">
        <path d="M7 25c4-13 12-19 26-18" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M10 23l5 1m-2-7 5 2m0-8 4 3m3-7 3 4" stroke="currentColor" strokeWidth="1.2" />
      </svg>
    )
  }
  return (
    <svg aria-hidden className="h-8 w-10" viewBox="0 0 40 32">
      <path d="M5 26h7v-6h7v-6h7V8h9" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  )
}

const DOOR_PLACEMENT_PRESETS = [
  { label: 'Hinged', value: 'hinged', width: 0.9, height: 2.1, leafCount: 1 },
  { label: 'Double', value: 'double', width: 1.5, height: 2.1, leafCount: 2 },
  { label: 'French', value: 'french', width: 1.5, height: 2.1, leafCount: 2 },
  { label: 'Folding', value: 'folding', width: 1.8, height: 2.1, leafCount: 4 },
  { label: 'Pocket', value: 'pocket', width: 0.9, height: 2.1, leafCount: 1 },
  { label: 'Barn', value: 'barn', width: 1, height: 2.1, leafCount: 1 },
  { label: 'Sliding', value: 'sliding', width: 1.5, height: 2.1, leafCount: 2 },
  {
    label: 'Garage sectional',
    value: 'garage-sectional',
    width: 2.7,
    height: 2.4,
    leafCount: 1,
  },
  { label: 'Garage roll-up', value: 'garage-rollup', width: 2.7, height: 2.4, leafCount: 1 },
  { label: 'Garage tilt-up', value: 'garage-tiltup', width: 2.7, height: 2.4, leafCount: 1 },
] as const

/**
 * Build tab for the open-source standalone editor — a preset-less replica of
 * the community Build sidebar. Clicking a type activates its raw tool, drawn
 * with the kind's own `def.defaults()`. The "Painting" type swaps in the
 * material-paint panel.
 */
export function BuildTab({ labeled = false }: { labeled?: boolean } = {}) {
  const [mepOpen, setMepOpen] = useState(false)
  const [selectedGroup, setSelectedGroup] = useState<BuildGroup | null>(null)
  const activeTool = useEditor((s) => s.tool)
  const mode = useEditor((s) => s.mode)
  const phase = useEditor((s) => s.phase)
  const slabName = useEditor((s) => s.toolDefaults.slab?.name)
  const surfaceMaterial = BUILD_SURFACES.find(({ label }) => label === slabName)?.label
  const plotSnapMode = useEditor((s) => s.snappingModeByContext.polygon)
  const roofDefaults = useEditor((s) => s.toolDefaults.roof)
  const windowDefaults = useEditor((s) => s.toolDefaults.window)
  const doorDefaults = useEditor((s) => s.toolDefaults.door)
  const stairDefaults = useEditor((s) => s.toolDefaults.stair)
  const floorplanMode = useFloorplanMode((s) => s.mode)
  const follow = useLiquidLineToolOptions((s) => s.follow)
  const toggleFollow = useLiquidLineToolOptions((s) => s.toggleFollow)
  useRegistryVersion()
  const registryReady = useSyncExternalStore(
    subscribeToClientMount,
    () => true,
    () => false,
  )
  const buildTypes = registryReady ? collectBuildTypes(floorplanMode) : BASE_BUILD_TYPES

  const ductContext =
    mode === 'build' && (activeTool === 'duct-segment' || activeTool === 'duct-fitting')
  const pipeContext =
    mode === 'build' &&
    (activeTool === 'pipe-segment' || activeTool === 'pipe-fitting' || activeTool === 'pipe-trap')
  const liquidLineContext = mode === 'build' && activeTool === 'liquid-line'

  const isMepItemActive = (item: MepItem) => mode === 'build' && activeTool === item.kind

  // Read at render time (not module scope): the registry is populated by the
  // app bootstrap, so enumerating earlier would race it and see no kinds.
  const roofFeatures = registryReady ? collectRoofFeatures() : []

  // Tile highlight derives from the single source of truth (the active tool /
  // mode), never a separate local selection — so keyboard shortcuts and panel
  // clicks always agree on which tile is lit.
  // The roof Features sub-grid arms roof-accessory tools (skylight, chimney,
  // …); keep the Roof tile lit (and its panel open) while any of them is the
  // active tool, the same way MEP stays lit for its sub-grid tools.
  const activeRoofFeatureId = getActiveRoofFeatureId(roofFeatures, activeTool)
  const isRoofFeatureActive = mode === 'build' && activeRoofFeatureId !== null
  const isMepActive =
    (mode === 'build' && !!activeTool && MEP_TOOL_KINDS.has(activeTool)) ||
    (mepOpen && (mode === 'select' || (mode === 'build' && activeTool === null)))
  const isKitchenActive = mode === 'build' && activeTool === 'cabinet'
  const parsedRoofType = RoofTypeSchema.safeParse(roofDefaults?.roofType)
  const activeRoofType = parsedRoofType.success ? parsedRoofType.data : 'gable'

  const isTypeActive = (type: BuildType) => {
    if (type.mode) return mode === type.mode
    if (type.id === 'site-boundary') return phase === 'site' && mode === 'select'
    if (type.id === 'paving') return mode === 'build' && activeTool === 'slab' && !!surfaceMaterial
    if (type.id === 'slab' && labeled && surfaceMaterial) return false
    if (type.id === 'mep') return isMepActive
    if (type.id === 'kitchen') return isKitchenActive
    if (type.id === 'roof')
      return mode === 'build' && (activeTool === 'roof' || isRoofFeatureActive)
    return mode === 'build' && activeTool === type.kind
  }

  const handleTypeClick = useCallback((type: BuildType) => {
    setMepOpen(type.id === 'mep')
    if (type.id === 'paving') {
      activateBuildTool('slab')
      useEditor.getState().setToolDefaults('slab', BUILD_SURFACES[0]!.defaults)
    } else if (type.id === 'site-boundary') {
      const editor = useEditor.getState()
      editor.setMode('select')
      editor.setPhase('site')
    } else if (type.mode === 'material-paint') {
      activatePaintMode()
    } else if (type.mode === 'terrain-sculpt') {
      activateTerrainSculptMode()
    } else if (type.id === 'mep') {
      const ed = useEditor.getState()
      ed.setPhase('structure')
      ed.setStructureLayer('elements')
      ed.setCatalogCategory(null)
      ed.setMode('build')
      ed.setTool(null)
    } else if (type.id === 'kitchen') {
      activateModularCabinetTool()
    } else if (type.kind) {
      activateBuildTool(type.kind)
    }
  }, [])

  // On open, land on the first build tool — parity with the community Build
  // sidebar, so switching to Build immediately arms a usable tool. Skip when a
  // Build-tab tool or special mode is already active: the current editor state
  // is the source of truth, including entry from another panel.
  const didInitRef = useRef(false)
  useEffect(() => {
    if (labeled || didInitRef.current) return
    didInitRef.current = true
    const ed = useEditor.getState()
    if (ed.mode === 'material-paint' || ed.mode === 'terrain-sculpt') return
    if (ed.mode === 'build' && ed.tool) return
    const firstType = buildTypes.find((t) => t.kind)
    if (firstType) handleTypeClick(firstType)
  }, [buildTypes, handleTypeClick, labeled])

  const haTypes = labeled
    ? [
        ...buildTypes.filter(({ id }) => id !== 'kitchen' && id !== 'cabinet'),
        ...OUTDOOR_BUILD_TYPES,
      ]
    : []
  const activeType = haTypes.find(isTypeActive)
  const group = selectedGroup ?? buildGroup(activeType?.id ?? 'wall')
  const showOptions = !labeled || (activeType && buildGroup(activeType.id) === group)

  return (
    <div className={cn('flex h-full flex-col gap-3 p-3', labeled && 'overflow-y-auto')}>
      {labeled ? (
        <>
          <div
            aria-label="Build categories"
            className="flex flex-wrap gap-1 border-border/70 border-b pb-2"
            role="group"
          >
            {BUILD_GROUPS.map(({ id, label, iconSrc }) => (
              <button
                aria-pressed={group === id}
                className={cn(
                  'flex min-h-9 items-center gap-1 rounded-lg px-1.5 font-medium text-[11px] transition-colors',
                  group === id
                    ? 'bg-sidebar-accent text-foreground'
                    : 'text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground',
                )}
                key={id}
                onClick={() => setSelectedGroup(id)}
                type="button"
              >
                <Image
                  alt=""
                  className="size-5 object-contain"
                  height={20}
                  src={iconSrc}
                  width={20}
                />
                {label}
              </button>
            ))}
          </div>
          <div className="grid shrink-0 grid-cols-[repeat(auto-fit,minmax(78px,1fr))] gap-1.5">
            {haTypes
              .filter(({ id }) => buildGroup(id) === group)
              .map((type) => (
                <BuildTile
                  active={isTypeActive(type)}
                  iconSrc={type.iconSrc}
                  key={type.id}
                  label={
                    type.id === 'mep'
                      ? 'Pipes & ducts'
                      : type.id === 'terrain'
                        ? 'Shape terrain'
                        : type.label
                  }
                  onClick={() => handleTypeClick(type)}
                  swatch={type.id === 'paving'}
                />
              ))}
          </div>
        </>
      ) : (
        <TooltipProvider delayDuration={0} disableHoverableContent>
          <div
            className="grid gap-1.5"
            style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(56px, 1fr))' }}
          >
            {buildTypes.map((type) => {
              const active = isTypeActive(type)
              return (
                <Tooltip key={type.id}>
                  <TooltipTrigger asChild>
                    <button
                      aria-pressed={active}
                      className={cn(
                        'group relative flex aspect-square items-center justify-center rounded-xl p-1 transition-colors focus-visible:ring-2 focus-visible:ring-ring',
                        active
                          ? 'bg-primary/10 ring-1 ring-primary/50'
                          : 'bg-muted/40 opacity-70 grayscale hover:bg-muted hover:opacity-100 hover:grayscale-0',
                      )}
                      onClick={() => {
                        triggerSFX('sfx:menu-click')
                        handleTypeClick(type)
                      }}
                      onMouseEnter={() => triggerSFX('sfx:menu-hover')}
                      type="button"
                    >
                      <Image
                        alt={type.label}
                        className="size-full object-contain transition-transform duration-200 group-hover:scale-110"
                        height={48}
                        src={type.iconSrc}
                        width={48}
                      />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="pointer-events-none" side="top">
                    {type.label}
                  </TooltipContent>
                </Tooltip>
              )
            })}
          </div>
        </TooltipProvider>
      )}

      {showOptions && (
        <div
          className={cn(
            'flex min-h-0 flex-1 flex-col',
            labeled && 'flex-[1_0_auto] border-border/70 border-t pt-3',
          )}
        >
          {activeType?.id === 'paving' ? (
            <div className="flex flex-col gap-2">
              <h3 className="font-medium text-sm">Surface finish</h3>
              <div className="grid grid-cols-2 gap-1.5">
                {BUILD_SURFACES.map((surface) => (
                  <BuildTile
                    active={surfaceMaterial === surface.label}
                    iconSrc={surface.iconSrc}
                    key={surface.material}
                    label={surface.label}
                    onClick={() => useEditor.getState().setToolDefaults('slab', surface.defaults)}
                    swatch
                  />
                ))}
              </div>
              <p className="text-muted-foreground text-xs">
                Draw the outline on the ground. Click the first point or press Enter to finish.
              </p>
            </div>
          ) : activeType?.id === 'site-boundary' ? (
            <div className="flex flex-col gap-2">
              <div
                aria-label="Plot boundary snapping"
                className="grid grid-cols-3 gap-1"
                role="group"
              >
                {(
                  [
                    ['grid', 'Grid'],
                    ['lines', 'Lines'],
                    ['off', 'Off'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    aria-pressed={plotSnapMode === value}
                    className="rounded-lg border border-border px-2 py-1.5 font-medium text-xs hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/15"
                    key={value}
                    onClick={() => useEditor.getState().setSnappingMode('polygon', value)}
                    type="button"
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="text-muted-foreground text-xs">
                Drag a corner flag to move it or drag an edge midpoint to add a corner. Shift
                switches snapping while you drag.
              </p>
            </div>
          ) : mode === 'material-paint' ? (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <MaterialPaintPanel />
            </div>
          ) : mode === 'terrain-sculpt' ? (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <TerrainSculptPanel />
            </div>
          ) : mode === 'build' && activeTool === 'window' ? (
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
              <div className="px-0.5 pt-1 font-medium text-muted-foreground text-xs">
                Window type
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {WINDOW_PLACEMENT_PRESETS.map((preset) => {
                  const selected = (windowDefaults?.windowType ?? 'fixed') === preset.value
                  return (
                    <button
                      aria-pressed={selected}
                      className={cn(
                        'rounded-lg px-2.5 py-2 text-left font-medium text-xs transition-colors',
                        selected
                          ? 'bg-primary/10 text-primary ring-1 ring-primary/50'
                          : 'bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground',
                      )}
                      key={preset.value}
                      onClick={() => {
                        triggerSFX('sfx:menu-click')
                        const current = useEditor.getState().toolDefaults.window ?? {}
                        useEditor.getState().setToolDefaults('window', {
                          ...current,
                          windowType: preset.value,
                          operationState: 0,
                          ...(preset.value === 'awning' ? { awningDirection: 'up' } : {}),
                          ...(preset.value === 'casement'
                            ? { casementStyle: 'single', hingesSide: 'left' }
                            : {}),
                        })
                      }}
                      type="button"
                    >
                      <span className="flex flex-col items-center gap-1 text-center">
                        <WindowPresetIcon type={preset.value} />
                        <span>{preset.label}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
              <p className="px-0.5 text-[11px] text-muted-foreground leading-relaxed">
                Choose the construction first, then click a wall to place it. Detailed dimensions,
                shape and operation remain editable after placement.
              </p>
            </div>
          ) : mode === 'build' && activeTool === 'door' ? (
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
              <div className="px-0.5 pt-1 font-medium text-muted-foreground text-xs">Door type</div>
              <div className="grid grid-cols-2 gap-1.5">
                {DOOR_PLACEMENT_PRESETS.map((preset) => {
                  const selected = (doorDefaults?.doorType ?? 'hinged') === preset.value
                  return (
                    <button
                      aria-pressed={selected}
                      className={cn(
                        'rounded-lg px-2.5 py-2 text-left font-medium text-xs transition-colors',
                        selected
                          ? 'bg-primary/10 text-primary ring-1 ring-primary/50'
                          : 'bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground',
                      )}
                      key={preset.value}
                      onClick={() => {
                        triggerSFX('sfx:menu-click')
                        const current = useEditor.getState().toolDefaults.door ?? {}
                        const garage = preset.value.startsWith('garage-')
                        useEditor.getState().setToolDefaults('door', {
                          ...current,
                          doorType: preset.value,
                          doorCategory: garage ? 'garage' : 'interior',
                          width: preset.width,
                          height: preset.height,
                          leafCount: preset.leafCount,
                          operationState: 0,
                        })
                      }}
                      type="button"
                    >
                      <span className="flex items-center gap-2">
                        <DoorPresetIcon type={preset.value} />
                        <span>{preset.label}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
              <p className="px-0.5 text-[11px] text-muted-foreground leading-relaxed">
                Choose a door construction, then place it on a wall. Detailed hardware and opening
                behaviour remain editable after placement.
              </p>
            </div>
          ) : mode === 'build' && activeTool === 'stair' ? (
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
              <div className="px-0.5 pt-1 font-medium text-muted-foreground text-xs">
                Stair type
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {STAIR_PLACEMENT_PRESETS.map((preset) => {
                  const selected = (stairDefaults?.stairType ?? 'straight') === preset.value
                  return (
                    <button
                      aria-pressed={selected}
                      className={cn(
                        'rounded-lg px-2 py-2 font-medium text-xs transition-colors',
                        selected
                          ? 'bg-primary/10 text-primary ring-1 ring-primary/50'
                          : 'bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground',
                      )}
                      key={preset.value}
                      onClick={() => {
                        triggerSFX('sfx:menu-click')
                        const current = useEditor.getState().toolDefaults.stair ?? {}
                        useEditor.getState().setToolDefaults('stair', {
                          ...current,
                          stairType: preset.value,
                          ...(preset.value === 'spiral'
                            ? { sweepAngle: Math.PI * 2, innerRadius: 0.15 }
                            : preset.value === 'curved'
                              ? { sweepAngle: Math.PI / 2, innerRadius: 0.9 }
                              : {}),
                        })
                      }}
                      type="button"
                    >
                      <span className="flex flex-col items-center gap-1">
                        <StairPresetIcon type={preset.value} />
                        <span>{preset.label}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
              <p className="px-0.5 text-[11px] text-muted-foreground leading-relaxed">
                Choose the stair geometry before placement. Detailed rise, destination, railing and
                dimensions remain editable after placement.
              </p>
            </div>
          ) : mode === 'build' && (activeTool === 'roof' || isRoofFeatureActive) ? (
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
              <div className="flex flex-col gap-2">
                <div className="px-0.5 pt-1 font-medium text-muted-foreground text-xs">
                  Roof type
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {ROOF_TYPE_OPTIONS.map((roofType) => {
                    const active = activeTool === 'roof' && activeRoofType === roofType.value
                    return (
                      <button
                        aria-pressed={active}
                        className={cn(
                          'rounded-lg px-2.5 py-2 text-left font-medium text-xs transition-colors',
                          active
                            ? 'bg-primary/10 text-primary ring-1 ring-primary/50'
                            : 'bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground',
                        )}
                        key={roofType.value}
                        onClick={() => {
                          triggerSFX('sfx:menu-click')
                          activateRoofType(roofType.value)
                        }}
                        onMouseEnter={() => triggerSFX('sfx:menu-hover')}
                        type="button"
                      >
                        {roofType.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <ToolOptionsPanel
                className="border-border/50 border-t pt-3"
                kind="roof"
                onSelect={() => {
                  const editor = useEditor.getState()
                  if (!(editor.mode === 'build' && editor.tool === 'roof'))
                    activateBuildTool('roof')
                }}
              />
              {activeRoofType === 'conical' && (
                <p className="border-border/50 border-t px-0.5 pt-3 text-[11px] text-muted-foreground leading-relaxed">
                  Select a curved wall to match its radius and arc.
                </p>
              )}

              {roofFeatures.length > 0 ? (
                <div className="flex flex-col gap-2 border-border/50 border-t pt-3">
                  <div className="px-0.5 font-medium text-muted-foreground text-xs">
                    Features & extensions
                  </div>
                  <TooltipProvider delayDuration={0} disableHoverableContent>
                    <div
                      className="grid gap-1.5"
                      style={{
                        gridTemplateColumns: labeled
                          ? 'repeat(auto-fill, minmax(78px, 1fr))'
                          : 'repeat(auto-fill, minmax(56px, 1fr))',
                      }}
                    >
                      {roofFeatures.map((feature) => {
                        const active = mode === 'build' && feature.id === activeRoofFeatureId
                        if (labeled) {
                          return (
                            <BuildTile
                              active={active}
                              iconSrc={feature.iconSrc}
                              key={feature.id}
                              label={feature.label}
                              onClick={() => activateRoofFeatureTool(feature)}
                            />
                          )
                        }
                        return (
                          <Tooltip key={feature.id}>
                            <TooltipTrigger asChild>
                              <button
                                aria-pressed={active}
                                className={cn(
                                  'group relative flex aspect-square items-center justify-center rounded-xl p-1 transition-all duration-200',
                                  active
                                    ? 'bg-primary/10 ring-1 ring-primary/50'
                                    : 'bg-muted/40 opacity-70 grayscale hover:bg-muted hover:opacity-100 hover:grayscale-0',
                                )}
                                onClick={() => {
                                  triggerSFX('sfx:menu-click')
                                  activateRoofFeatureTool(feature)
                                }}
                                onMouseEnter={() => triggerSFX('sfx:menu-hover')}
                                type="button"
                              >
                                <Image
                                  alt={feature.label}
                                  className="size-full object-contain transition-transform duration-200 group-hover:scale-110"
                                  height={48}
                                  src={feature.iconSrc}
                                  width={48}
                                />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent className="pointer-events-none" side="top">
                              {feature.label}
                            </TooltipContent>
                          </Tooltip>
                        )
                      })}
                    </div>
                  </TooltipProvider>
                </div>
              ) : null}
            </div>
          ) : isKitchenActive ? (
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
              <div className="px-0.5 pt-1 font-medium text-muted-foreground text-xs">Kitchen</div>
              <TooltipProvider delayDuration={0} disableHoverableContent>
                <div
                  className="grid gap-1.5 px-0.5"
                  style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(56px, 1fr))' }}
                >
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        className="group relative flex aspect-square items-center justify-center rounded-xl bg-primary/10 p-1 ring-1 ring-primary/50 transition-all duration-200"
                        onClick={() => {
                          triggerSFX('sfx:menu-click')
                          activateModularCabinetTool()
                        }}
                        onMouseEnter={() => triggerSFX('sfx:menu-hover')}
                        type="button"
                      >
                        <Image
                          alt="Modular Cabinet"
                          className="size-full object-contain transition-transform duration-200 group-hover:scale-110"
                          height={48}
                          src={MODULAR_CABINET_ICON}
                          width={48}
                        />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className="pointer-events-none" side="top">
                      Modular Cabinet
                    </TooltipContent>
                  </Tooltip>
                </div>
              </TooltipProvider>
            </div>
          ) : isMepActive ? (
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
              <div className="px-0.5 pt-1 font-medium text-muted-foreground text-xs">
                {labeled ? 'Pipes & ducts' : 'MEP'}
              </div>
              <TooltipProvider delayDuration={0} disableHoverableContent>
                <div
                  className="grid gap-1.5 px-0.5"
                  style={{
                    gridTemplateColumns: labeled
                      ? 'repeat(auto-fill, minmax(78px, 1fr))'
                      : 'repeat(auto-fill, minmax(56px, 1fr))',
                  }}
                >
                  {MEP_ITEMS.map((item) => {
                    const active = isMepItemActive(item)
                    if (labeled) {
                      return (
                        <BuildTile
                          active={active}
                          iconSrc={item.iconSrc}
                          key={item.id}
                          label={item.label}
                          onClick={() => activateBuildTool(item.kind)}
                        />
                      )
                    }
                    return (
                      <Tooltip key={item.id}>
                        <TooltipTrigger asChild>
                          <button
                            aria-pressed={active}
                            className={cn(
                              'group relative flex aspect-square items-center justify-center rounded-xl transition-all duration-200',
                              active
                                ? 'bg-primary/10 ring-1 ring-primary/50'
                                : 'bg-muted/40 opacity-70 grayscale hover:bg-muted hover:opacity-100 hover:grayscale-0',
                            )}
                            onClick={() => {
                              triggerSFX('sfx:menu-click')
                              activateBuildTool(item.kind)
                            }}
                            onMouseEnter={() => triggerSFX('sfx:menu-hover')}
                            type="button"
                          >
                            <Image
                              alt={item.label}
                              className="size-full object-contain transition-transform duration-200 group-hover:scale-110"
                              height={48}
                              src={item.iconSrc}
                              width={48}
                            />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent className="pointer-events-none" side="top">
                          {item.label}
                        </TooltipContent>
                      </Tooltip>
                    )
                  })}
                </div>
              </TooltipProvider>

              {(['duct-fitting', 'pipe-fitting'] as const)
                .filter((kind) => (kind === 'duct-fitting' ? ductContext : pipeContext))
                .map((kind) => (
                  <ToolOptionsPanel
                    active={activeTool === kind}
                    key={kind}
                    getChoiceThumbnail={(option, value) => {
                      if (option.id !== 'fittingType') return undefined
                      if (kind === 'duct-fitting' && value === 'elbow')
                        return '/icons/duct-fitting.webp'
                      return `/icons/fittings/${kind === 'duct-fitting' ? 'duct' : 'pipe'}-${value}.webp`
                    }}
                    kind={kind}
                    onSelect={(option, value) => {
                      if (activeTool !== kind) {
                        const defaults = useEditor.getState().toolDefaults[kind]
                        activateBuildTool(kind)
                        if (defaults) useEditor.getState().setToolDefaults(kind, defaults)
                      }
                      option.set(value)
                    }}
                  />
                ))}

              {liquidLineContext ? (
                <div className="flex flex-col gap-1.5">
                  <span className="text-muted-foreground text-xs">Liquid Line</span>
                  <button
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-all duration-200',
                      follow
                        ? 'bg-primary/10 ring-1 ring-primary/50'
                        : 'bg-muted/40 hover:bg-muted',
                    )}
                    onClick={() => {
                      triggerSFX('sfx:menu-click')
                      toggleFollow()
                    }}
                    onMouseEnter={() => triggerSFX('sfx:menu-hover')}
                    type="button"
                  >
                    <span>Follow lineset</span>
                    <span className="text-muted-foreground text-xs">{follow ? 'On' : 'Off'}</span>
                  </button>
                  <span className="px-1 text-[11px] text-muted-foreground">
                    {follow
                      ? 'Click a lineset to lay the line beside it.'
                      : 'Trace a line alongside an existing lineset (F).'}
                  </span>
                </div>
              ) : null}
            </div>
          ) : mode === 'build' && activeTool ? (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <ToolOptionsPanel
                kind={activeTool}
                onSelect={() => {
                  if (
                    !(
                      useEditor.getState().mode === 'build' &&
                      useEditor.getState().tool === activeTool
                    )
                  ) {
                    activateBuildTool(activeTool)
                  }
                }}
              />
            </div>
          ) : null}
        </div>
      )}
    </div>
  )
}
