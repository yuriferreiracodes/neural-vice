import { Room } from './Room'
import { BarCounter } from './BarCounter'
import { BackBar } from './BackBar'
import { Lounge } from './Lounge'
import { GameArea } from './GameArea'
import { Decor } from './Decor'
import { Lighting } from './Lighting'

/** The whole bar interior. Each zone is its own module with its own colliders. */
export function Bar() {
  return (
    <group>
      <Lighting />
      <Room />
      <BarCounter />
      <BackBar />
      <Lounge />
      <GameArea />
      <Decor />
    </group>
  )
}
