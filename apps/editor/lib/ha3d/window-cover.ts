import {
  type AssetInput,
  type ItemNode as Item,
  ItemNode,
  type WallNode,
  type WindowNode,
} from '@pascal-app/core'
import { coverAssetKind } from './cover-assets'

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
