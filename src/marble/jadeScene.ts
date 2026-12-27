import { createMarbleScene, type MarbleScene, type MarbleSceneOptions } from './scene'

/** Green Jade uses the Day Marble scene, geometry, and lighting, with jade maps. */
export function createJadeScene(options: MarbleSceneOptions): Promise<MarbleScene> {
  return createMarbleScene({ ...options, stone: 'jade' })
}
