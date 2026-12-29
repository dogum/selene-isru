import {visible} from './unlocks.js'

// The renderer gets only a chapter number. Early construction, freight and
// resources still belong to the simulation. Don't change a save to hide a rig.
// Free play, studio previews and older saves have no chapter restriction.
export function revealed(scene,id){
 const chapter=scene.userData?.chapter
 return !chapter||visible({story:{chapter}},id)
}
