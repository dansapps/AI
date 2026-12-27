# What was tested

All numbers below come from the files in `reports/`. Machine: NVIDIA GeForce RTX 5070 Ti, driver 620.85.02, Linux, Chrome 159.0.8154.112.

## Performance

A 38-second drive through traffic, rain and combat (seed 3, Expert rivals, all mirrors on), in headless Chrome, frame limit off.

| | 1440p, High | 1080p, Balanced |
| --- | --- | --- |
| Resolution | 2560x1440 | 1920x1080 |
| Render scale | 1 | 1 |
| Frame time, median | 3.1 ms | 2.6 ms |
| Frame time, 95th percentile | 8.2 ms | 4.5 ms |
| 1% low | 60.5 fps | 88.6 fps |
| GPU time, median | 2.51 ms | 1.77 ms |
| GPU time, 95th percentile | 11.26 ms | 5.67 ms |
| Simulation time dropped | 0.008 s | 0.006 s |

GPU cost per pass at 1440p, from timer queries: reflection 0.30 ms, mirrors 0.19 ms, world 1.22 ms, cockpit 0.72 ms, post 0.13 ms, rain glass 0.09 ms.

Headless Chrome does not present to a display, so vsync pacing on a real monitor is not covered.

## AI-only races, 24 seeds per difficulty

| Difficulty | Finished | Recoveries | Passes per car | Barrier hits per car | Contacts per car | Field spread | Closest attacks on the player | Shortest warning before a hit | Rule violations |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Touring | 144 of 144 | 0 | 2.6 | 0.06 | 0.6 | 3.2 s | 12.6 s | 2.20 s | 0 |
| Standard | 144 of 144 | 0 | 3.7 | 0.22 | 1.0 | 4.0 s | 8.6 s | 1.60 s | 0 |
| Expert | 144 of 144 | 0 | 2.4 | 0.39 | 0.6 | 6.3 s | 5.4 s | 1.10 s | 0 |

Rule violations counts charge outside its limits, invalid positions and two simultaneous locks on the player.

Oil slicks per race: Touring 5.0 dropped, 9.6 cars caught, 0.1 of them the player. Standard 7.4 dropped, 11.5 cars caught, 1.9 of them the player. Expert 9.3 dropped, 15.0 cars caught, 3.0 of them the player.

## Does the field stay with a leading player?

Stand-in players of known speed take the seat, 40 races per row, with the chase off and on. `human` is quick on the straights and untidy in corners. Gaps are to the nearest rival while the player leads, `bumper` is time with a rival within 25 m, and `pack` is how many rivals are within 2.5 s.

```
standard, 40 races each. Gaps are to the nearest rival while the player leads.
player  chase | 7.6 km  | led s | gap s | <1 s  >3 s bumper pack | alongside lead lost moves made | locks hits oil | wins podiums | margin when won | walls/car contacts recov push
owner   off   | 133.9   |   53  | 1.69  |  34%   27%   19%  2.0  |   0.9       0.3    0.0   0.0  | 5.4  3.8  0.9 | 22/40  35/40 | 4.08 s          | 0.17  0.3  0  0.00
owner   on    | 134.9   |   25  | 0.22  |  92%    0%   81%  4.7  |   1.2       0.7    2.8   0.5  | 7.8  4.8  1.1 | 15/40  36/40 | 0.27 s          | 0.18  0.9  0  0.30
human   off   | 131.5   |   67  | 2.57  |  24%   46%   13%  1.4  |   0.9       0.1    0.0   0.0  | 5.0  3.6  0.5 | 31/40  39/40 | 5.65 s          | 0.22  0.5  0  0.00
human   on    | 132.4   |   53  | 0.52  |  74%    0%   52%  3.9  |   1.4       0.6    2.0   0.3  | 5.7  4.1  0.6 | 28/40  39/40 | 0.93 s          | 0.17  0.7  0  0.58
ace     off   | 131.0   |   70  | 2.93  |  21%   50%   11%  1.3  |   0.8       0.0    0.0   0.0  | 4.9  3.6  0.6 | 32/40  40/40 | 6.34 s          | 0.23  0.5  0  0.00
ace     on    | 131.7   |   55  | 0.89  |  53%    0%   34%  3.4  |   1.2       0.5    1.5   0.2  | 5.4  3.8  0.5 | 28/40  39/40 | 1.59 s          | 0.17  0.9  0  0.57

touring, 40 races each. Gaps are to the nearest rival while the player leads.
player  chase | 7.6 km  | led s | gap s | <1 s  >3 s bumper pack | alongside lead lost moves made | locks hits oil | wins podiums | margin when won | walls/car contacts recov push
casual  off   | 139.7   |   91  | 1.06  |  51%   10%   37%  2.4  |   1.4       0.6    0.0   0.0  | 5.7  0.3  0.4 | 36/40  40/40 | 2.32 s          | 0.21  0.6  0  0.00
casual  on    | 139.9   |   76  | 0.39  |  98%    0%   51%  3.9  |   1.9       1.1    2.2   0.8  | 7.5  0.6  0.6 | 34/40  40/40 | 0.50 s          | 0.13  0.8  0  0.15
steady  off   | 135.5   |  112  | 3.01  |  23%   46%   14%  1.4  |   1.4       0.3    0.0   0.0  | 3.4  0.1  0.1 | 40/40  40/40 | 6.68 s          | 0.19  0.6  0  0.00
steady  on    | 135.8   |   99  | 0.87  |  68%    1%   17%  3.1  |   1.6       0.6    0.9   0.4  | 5.2  0.4  0.1 | 40/40  40/40 | 0.94 s          | 0.07  0.7  0  0.41
human   off   | 129.2   |  114  | 6.79  |   9%   78%    5%  0.8  |   1.0       0.0    0.0   0.0  | 1.8  1.2  0.1 | 40/40  40/40 | 14.61 s          | 0.15  0.7  0  0.00
human   on    | 129.3   |  113  | 1.97  |  20%   19%    7%  1.5  |   1.4       0.3    0.5   0.3  | 1.6  1.1  0.1 | 40/40  40/40 | 3.40 s          | 0.14  0.7  0  0.58

expert, 40 races each. Gaps are to the nearest rival while the player leads.
player  chase | 7.6 km  | led s | gap s | <1 s  >3 s bumper pack | alongside lead lost moves made | locks hits oil | wins podiums | margin when won | walls/car contacts recov push
owner   off   | 133.9   |    7  | 1.03  |  52%   18%   34%  2.9  |   0.3       0.1    0.0   0.0  | 7.6  5.8  2.2 |  2/40  12/40 | 4.20 s          | 0.32  0.6  0  0.00
owner   on    | 134.3   |    2  | 0.70  |  26%    0%    7%  3.2  |   0.1       0.0    0.4   0.0  | 8.4  6.6  2.3 |  1/40  11/40 | 0.90 s          | 0.38  0.7  0  0.03
human   off   | 132.4   |   18  | 1.08  |  48%   13%   30%  2.6  |   0.4       0.2    0.0   0.0  | 9.2  7.4  1.6 | 10/40  30/40 | 2.51 s          | 0.29  0.6  0  0.00
human   on    | 132.7   |    9  | 0.20  | 100%    0%   98%  4.5  |   0.5       0.3    1.5   0.2  | 9.7  7.8  1.6 |  6/40  29/40 | 0.23 s          | 0.29  0.9  0  0.18
ace     off   | 131.9   |   25  | 1.28  |  49%   18%   29%  2.4  |   0.5       0.2    0.0   0.0  | 8.6  6.7  1.3 | 14/40  30/40 | 2.99 s          | 0.37  0.8  0  0.00
ace     on    | 132.0   |   18  | 0.42  |  82%    0%   59%  4.1  |   0.6       0.4    1.3   0.3  | 7.6  6.0  1.6 | 12/40  33/40 | 0.90 s          | 0.30  1.1  0  0.29
```

## Pace calibration

Clean time should equal reference time divided by the pace fraction.

```
clean reference without overdrive 147.98 146.38
pace 0.87 time 170.17 effective 0.870
pace 0.9 time 163.94 effective 0.903
pace 0.93 time 158.35 effective 0.935
pace 0.97 time 151.76 effective 0.975
```

## Simulated novice

On/off keys, 220 ms late, early braking, no gadgets. This is a stand-in, not a human play test.

```
touring   P2 P3 P2 P2 P3 P3 P2 P2 | podiums 8/8 | mean time 161.1 | barrier hits per run 2.3
standard  P6 P6 P6 P6 P6 P6 P6 P6 | podiums 0/8 | mean time 160.6 | barrier hits per run 0.6
expert    P6 P6 P6 P6 P6 P6 P6 P6 | podiums 0/8 | mean time 160.6 | barrier hits per run 0.3
```

## Automated checks

`npm test` runs 71 tests without a browser: vehicle calibration, the oil slick, the chase, wiper geometry, the single-file build, road seams in both directions, warning times, each defense, line of sight, scanner rules, failed commands, branch access, recovery, and identical results at 30, 60 and 120 rendered fps.

`npm run test:browser` opens `NightRelay.html` from disk in a real browser and runs the checks below. Passed: 25 of 25 in Chrome 159.0.8154.112, 25 of 25 in Brave 159.0.8154.113. The list is from Chrome.

- Pass: mirrors show a car on the driver's left at the left
- Pass: missing music and effects never block the race
- Pass: controller drives, fires, navigates menus and disconnects safely
- Pass: start with one key, control inside three seconds, music after a gesture
- Pass: score loops without gaps, hands off fast and never stacks
- Pass: combat, repeated triggers, pause, muted slider and restart keep one score
- Pass: ten restarts leave no growing memory, handlers, sources or bodies
- Pass: restart immediately before the split is clean
- Pass: rebinding, saving and a damaged save
- Pass: time trial and practice run to their own finish
- Pass: pause for 20 seconds holds clock, rivals, charge, wipers and audio
- Pass: winning without a scan keeps victory and withholds the contract
- Pass: a failing part never freezes the picture
- Pass: a lost graphics context keeps the race and continues it on the same tick
- Pass: six modeled cars swap detail with distance and hide only the driver's own cabin
- Pass: the kit card, the gadget list and the oil key work together
- Pass: a stalled display pauses the race and says so
- Pass: a missing car model is explained instead of a blank page
- Pass: arrow keys only drive while racing
- Pass: losing focus clears held keys and pauses
- Pass: the file runs on its own from disk, offline, with every sound and typeface inside
- Pass: blocked storage still lets you play
- Pass: every menu button stays inside a small laptop window
- Pass: a recorded run replays to the same tick
- Pass: a copy that was cut off explains itself

## Inspected by eye

Cockpit captures at 1600x900, 1920x1080 and 3440x1440 across the whole route, car exteriors, menus, the thermal visor and an incoming lock.

## Not tested

- Human play beyond the owner's first drive. Difficulty, oil balance and beginner handling need more people.
- Sound by ear. Loop seams, handoff speed, peak level and playback counts were measured from rendered audio.
- **The reported tunnel freeze.** It has not been reproduced: 48 messy simulated runs, real-key drives in a windowed Brave, cold shader caches and GL and Vulkan backends all passed through. The paths that could freeze silently now recover or explain themselves, and the problem log records the cause.
- A physical controller. The browser check uses a simulated standard gamepad.
- Windows, Firefox and other GPUs.
- Display pacing with vsync on a monitor.

To repeat any of it, run the matching command from the README.
