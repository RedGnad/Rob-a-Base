import { engine, EngineInfo } from '@dcl/sdk/ecs'
import { isMobile } from '@dcl/sdk/platform'
import { room } from '../shared/messages'
import { BUILD } from './build-stamp'

/*
  TEMPORARY, for the V1 playtest: every client reports its own frame rate to the server, once a minute.

  The V1 scope (section 7) asks for 60 FPS on recommended desktop hardware and 30 FPS on mobile,
  "with measurements recorded against named devices and player counts". The founder has no
  compatible phone (8 Dec 2026), so the playtesters' phones are the only ones there will be, and
  nobody reads a counter while they play. Both clients give a scene the engine's frame counter and
  the scene's running time (`EngineInfo`); the phone client fills them from Godot's process frames
  (godot-explorer, `scene_runner/update_scene.rs`, read 8 Dec 2026). Frames over seconds is the
  frame rate the player actually had.

  A minute's average and its worst five seconds go to the server with the platform and the build;
  the server writes one log line with the number of players present (server/frame-rate.ts). The
  device model is not visible to a scene. Nothing is drawn on screen.
*/
const WINDOW_S = 5
/** Windows per report: one report a minute. */
const WINDOWS_PER_REPORT = 12

export function setupFrameRate(): void {
  let windowFrame = -1
  let windowTime = 0
  let reportFrame = -1
  let reportTime = 0
  let worst = Infinity
  let windows = 0
  let minute = 0
  engine.addSystem(() => {
    const info = EngineInfo.getOrNull(engine.RootEntity)
    if (info === null || info.totalRuntime <= 0) return
    const frame = info.frameNumber
    const time = info.totalRuntime
    if (windowFrame < 0) { windowFrame = frame; windowTime = time; reportFrame = frame; reportTime = time; return }
    if (time - windowTime < WINDOW_S) return
    worst = Math.min(worst, (frame - windowFrame) / (time - windowTime))
    windowFrame = frame
    windowTime = time
    windows += 1
    if (windows < WINDOWS_PER_REPORT) return
    minute += 1
    const average = (frame - reportFrame) / (time - reportTime)
    void room.send('frameRate', { average, worst, phone: isMobile(), build: BUILD, minute })
    reportFrame = frame
    reportTime = time
    worst = Infinity
    windows = 0
  })
}
