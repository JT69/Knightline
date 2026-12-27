import type { LookPieces } from './lookPieces'
import { createLookPieces } from './lookPieces'
import { loadStauntonGeometry, MODEL_SCALE, STAUNTON_NODE } from './staunton'
import { disposeWoodMaps } from './woodGrain'
import { createWoodMaterial } from './woodMaterial'

export async function loadEbonyPieces(): Promise<LookPieces> {
  const geos = await loadStauntonGeometry()
  return createLookPieces({
    geometryFor: (color, type) => {
      const geo = geos.get(STAUNTON_NODE[color][type])
      if (!geo) throw new Error(`Missing piece mesh ${STAUNTON_NODE[color][type]}`)
      return geo
    },
    scale: MODEL_SCALE,
    faceKnights: false,
    materialFor: (color, _type, index, high) => createWoodMaterial(color === 'w' ? 'ivory' : 'ebony', high, index * 0.37),
    disposeGeometry: () => {
      for (const geo of geos.values()) geo.dispose()
      disposeWoodMaps()
    },
  })
}
