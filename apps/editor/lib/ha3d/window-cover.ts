import {
  type AnyNode,
  type AnyNodeId,
  type AssetInput,
  activeSceneCommitNodeIds,
  getSceneHistoryPauseDepth,
  type ItemNode as Item,
  ItemNode,
  pauseSceneHistory,
  resumeSceneHistory,
  type useScene,
  type WallNode,
  type WindowNode,
} from '@pascal-app/core'
import { coverAssetKind, coverWindowId } from './cover-assets'

export type CoverMountSide = 'interior' | 'exterior'

export function windowCoverMountSide(window: WindowNode, cover: Item): CoverMountSide {
  return cover.side === (window.side ?? 'front') ? 'interior' : 'exterior'
}

export function fitWindowCover(
  window: WindowNode,
  wall: WallNode,
  asset: AssetInput,
  current?: Item,
  mountSide?: CoverMountSide,
) {
  const kind = coverAssetKind(asset.id)
  const inside = window.side ?? 'front'
  const exterior = kind === 'facade' || kind === 'shutter'
  const outside = mountSide ? mountSide === 'exterior' : exterior
  const side = outside ? (inside === 'front' ? 'back' : 'front') : inside
  const extraWidth = kind === 'curtain' ? 0.24 : exterior ? 0.1 : 0.04
  const extraHeight = kind === 'curtain' ? 0.16 : 0.06
  const [width, height] = ItemNode.shape.asset.parse(asset).dimensions
  return ItemNode.parse({
    ...current,
    parentId: wall.id,
    asset,
    side,
    scale: [(window.width + extraWidth) / width, (window.height + extraHeight) / height, 1],
    position: [
      window.position[0],
      window.position[1] - window.height / 2 - extraHeight / 2,
      ((side === 'front' ? 1 : -1) * (wall.thickness ?? 0.1)) / 2,
    ],
    rotation: [0, side === 'front' ? 0 : Math.PI, 0],
    metadata: {
      ...(current?.metadata && typeof current.metadata === 'object' ? current.metadata : {}),
      ha3dCoverWindowId: window.id,
    },
  })
}

export function syncWindowCoverSizes(scene: typeof useScene) {
  return scene.subscribe((current, previous) => {
    if (current.nodes === previous.nodes || current.readOnly || getSceneHistoryPauseDepth()) return

    const updates: { id: AnyNodeId; data: Partial<AnyNode> }[] = []
    for (const id of activeSceneCommitNodeIds() ?? []) {
      const window = current.nodes[id]
      const before = previous.nodes[id]
      if (window?.type !== 'window' || before?.type !== 'window') continue
      if (window.width === before.width && window.height === before.height) continue
      const wall = window.parentId ? current.nodes[window.parentId as AnyNodeId] : undefined
      if (wall?.type !== 'wall') continue

      for (const childId of wall.children) {
        const cover = current.nodes[childId]
        if (cover?.type !== 'item' || coverWindowId(cover) !== window.id) continue
        const fitted = fitWindowCover(
          window,
          wall,
          cover.asset,
          cover,
          windowCoverMountSide(window, cover),
        )
        updates.push({
          id: cover.id,
          data: {
            position: [cover.position[0], fitted.position[1], cover.position[2]],
            scale: [fitted.scale[0], fitted.scale[1], cover.scale[2]],
          },
        })
      }
    }

    if (!updates.length) return
    // Keep the derived sizes in the same commit and undo step as the window resize.
    pauseSceneHistory(scene)
    try {
      current.updateNodes(updates)
    } finally {
      resumeSceneHistory(scene)
    }
  })
}
