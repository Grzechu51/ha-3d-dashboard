'use client'

import { emitter } from '@pascal-app/core'
import useEditor from '../../../store/use-editor'
import { ActionButton } from './action-button'

export function CameraActions({ hideOrbit = false }: { hideOrbit?: boolean }) {
  // Orbit stays useful in 2D-only (it spins the synced floorplan view), but
  // top view only tilts the hidden 3D camera — pointless without the canvas.
  const is2dOnly = useEditor((s) => s.viewMode === '2d')

  const goToTopView = () => {
    emitter.emit('camera-controls:top-view')
  }

  const orbitCW = () => {
    emitter.emit('camera-controls:orbit-cw')
  }

  const orbitCCW = () => {
    emitter.emit('camera-controls:orbit-ccw')
  }

  return (
    <div className="flex items-center gap-1">
      {!hideOrbit && (
        <>
          {/* Orbit CCW */}
          <ActionButton
            className="group hover:bg-white/5"
            label="Orbit Left"
            onClick={orbitCCW}
            size="icon"
            variant="ghost"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              alt="Orbit Left"
              className="h-6 w-6 -scale-x-100 object-contain opacity-70 transition-opacity group-hover:opacity-100"
              height={24}
              src="/icons/rotate.webp"
              width={24}
            />
          </ActionButton>

          {/* Orbit CW */}
          <ActionButton
            className="group hover:bg-white/5"
            label="Orbit Right"
            onClick={orbitCW}
            size="icon"
            variant="ghost"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              alt="Orbit Right"
              className="h-6 w-6 object-contain opacity-70 transition-opacity group-hover:opacity-100"
              height={24}
              src="/icons/rotate.webp"
              width={24}
            />
          </ActionButton>
        </>
      )}

      {/* Top View */}
      {!is2dOnly && (
        <ActionButton
          className="group hover:bg-white/5"
          label="Top View"
          onClick={goToTopView}
          size="icon"
          variant="ghost"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            alt="Top View"
            className="h-6 w-6 object-contain opacity-70 transition-opacity group-hover:opacity-100"
            height={24}
            src="/icons/topview.webp"
            width={24}
          />
        </ActionButton>
      )}
    </div>
  )
}
