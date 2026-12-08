# tinyfoot

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/mikkoikoi/tinyfoot/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/mikkoikoi/tinyfoot/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**Tinyfoot Cup** is a chibi five-a-side football game for the browser, in 3D. The Tangerine Puffins
(orange) meet the Cobalt Otters (blue) for two halves on a marked pitch in a full little stadium.
You play the Puffins with keyboard and mouse or an Xbox controller; the Otters and your own
teammates are run by the game.

![Kick-off, seen wide from the gantry](screenshots/1-kickoff-wide.jpg)

## What is in it

- **A whole match.** Kick-off, throw-ins, corners, goal kicks, half time and a full-time card with
  the scorers and the stats. The scoreboard keeps both scores and the match clock the whole time.
- **Real dead balls.** At a throw-in, corner or goal kick the ball is out of play until the taker
  throws or kicks it: nobody can win it, the other side stands off (outside the box at a goal kick)
  and marks, and the taking side runs its routine (runners to the near and far post at a corner).
  At your own you aim and choose short or long. A keeper holding the ball can't be tackled either.
- **Passes, shots and pressing with weight.** Hold to charge a pass or a shot; a pass travels along
  the grass to a teammate's run, a through ball goes into space, a shot rises with its power and
  leaves a trail. Without the ball you press, tackle, slide or call a second presser.
- **Stamina that matters.** Sprinting and pressing drain the bar over each head; a tired player is
  slower and loses more tackles, and a tired team stops pressing, so shaping a move beats chasing the ball.
- **Keepers that save.** They set, dive, catch or parry wide, and rush out at a runner who is through.
- **A broadcast camera.** Wide at kick-off, it slides ahead of the play when you attack and back
  toward your goal when you defend, then closes in on a goal and on the winners at full time.
- **A crowd that reacts.** Fans rise as the ball nears a goal, cheer and wave flags at a goal for
  their side, groan at a miss; the stadium screen and the sound follow the match.
- **All made in code.** Every model (big-headed players with six hair styles and their own faces),
  texture, kit, the stadium and every sound is built by the game itself. three.js is the only library.

| | | |
| --- | --- | --- |
| ![The attack camera as a shot rises](screenshots/2-attack-cam.jpg) | ![The defend camera as the Otters come forward](screenshots/3-defend-cam.jpg) | ![Full time](screenshots/4-fulltime.jpg) |

## Controls

| Do | With |
| --- | --- |
| Run / sprint | WASD or arrows / Shift |
| Pass (hold for power) or tackle | J or left click |
| Shoot (hold for power) or slide | K or right click |
| Through ball or call a second presser | L or Space |
| Lofted pass, or send the keeper out | U / I |
| Switch player | Q or Tab |
| Aim | mouse |
| Mute / pause | M / P |

An Xbox controller (or any pad the browser maps the standard way) works too: left stick or d-pad
run, right stick aims. With the ball: A low pass, B lofted pass, X shoot (hold for power), Y
through ball. Without it: A press and tackle, B sliding tackle, X call a teammate to press, Y send
the keeper out. RB or RT sprint, LB switch, Menu pause, View mute, A starts and restarts. It rumbles on shots,
tackles and goals.

## Run it

```
node serve.ts
```

then open http://localhost:8080 in a desktop browser. Any static file server for `game/` works; the
game makes no network request.

## How the source is laid out

- `game/src/match/`: the ball's physics, the match state, the flow of a match (goals, halves) and
  the set pieces (throw-ins, corners, goal kicks).
- `game/src/players/`: one player's movement and stamina, actions (pass, shoot, tackle), team tactics,
  the outfield and keeper brains, and the human controller.
- `game/src/camera/`: the broadcast camera.
- `game/src/render/`: the scene, pitch, stadium, crowd, player rig, faces, kits, animation, ball and effects.
- `game/src/core/`: keyboard and mouse input, the controller, maths and the seeded random numbers.
- `game/src/audio/`, `game/src/ui/`: synthesized sound, the scoreboard and screens.
- `main.ts` hands the game in for make.fun; `tools/` holds the play-test and screenshot scripts.

## License

MIT, see [LICENSE](LICENSE). three.js (vendored in `game/vendor/`) is MIT, copyright its authors.
