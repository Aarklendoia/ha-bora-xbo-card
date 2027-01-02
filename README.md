# BORA X BO Card

A Lovelace card for the BORA X BO steam oven, built around the way this oven actually works. An independent project, not affiliated with BORA.

<p>
  <img src="docs/screenshot-light.png" alt="The card in a light theme, in French, reading an oven through the BORA One integration" width="420" />
  <img src="docs/screenshot-dark.png" alt="The card in a dark theme, in English, for an oven that is not connected" width="420" />
</p>

The X BO has no top heat, bottom heat or grill element to pick. It cooks with moving air and a climate, which a thermostat or a generic oven card cannot show:

- **Humidity goes from −100 to +100 %**, in steps of 20. Above zero the oven adds steam; below zero it draws humid air out to brown the food. The slider fills from its middle.
- **Modes are climates.** Hot air, with humidity, steam and hot-air grill are read from the temperature and the humidity, and choosing one sets both.
- **Cooking ends on a time or on a core temperature**, measured by the four-point probe.
- **The door opens after the steam is drawn out.** The card shows the extraction, and can open at once.
- **Cooldown, steam jet, intensive cleaning and the odour filter** have their place.

- **The drawing is an X BO**, after the figures of the manual, and moves with the programme: hot air going round, steam rising, humid air leaving, water during a cleaning or a cooldown. The cavity glows with its temperature. Nothing moves when the system asks for reduced motion.

It also has the six settings BORA publishes in the manual, and its table for adapting a recipe written for a conventional oven.

The card speaks French and English, following Home Assistant's language.

## Ways to use it

**With the [BORA One integration](https://github.com/anzezupi/ha-bora-one)**, an unofficial project that reads the X BO locally over Bluetooth. The card finds the oven by itself, even if its entities were renamed:

```yaml
type: custom:bora-xbo-card
```

It shows the programme and its step, the temperature, humidity and core temperature with their settings, the time left (of the shutdown too), the timer and the child lock. The oven accepts a single command, stopping the programme; the card asks first, because it can only be started again on the oven.

What this link does not give, the card does not make up:

- A cleaning comes without a time left. The card **estimates** its end from its start, found in Home Assistant's history, and from the time an intensive cleaning took on a real oven (4 h 03 min). It varies, says the manual: set `cleaning_duration` to what yours takes. The oven has not been seen telling a quick cleaning from an intensive one, so the time is given as the end "if intensive".
- A drying (12 min) is announced exactly like a cleaning. The card says "Cleaning or drying" for 5 minutes, then goes by the temperature: above 100 °C it is a drying, since the water of a cleaning cools the oven. This rests on one recording of each.
- The integration reports a finished cleaning as stopped. The card calls it finished when it lasted at least 90 % of `cleaning_duration`, until the oven is switched off.
- The probe measures the air when it is not in the food, so its temperature is shown only with a core temperature set.
- The oven does not tell preheating or cooldown apart from cooking, and the firmware tested (01.08.009) never reports the door, not even when it is opened, nor the light. There is no steam extraction or cleaning gauge either.
- The integration reports a humidity setting of 0 % or less as unknown. The card then shows no humidity, even if the oven is drawing humid air out.

This was written from the integration's code (1.0.7b4) and its users' reports, and tested against simulated entities. On a real oven, standby, a whole intensive cleaning, two reheatings, a drying and the shutdown have been followed so far, by their values.

**Without a connected oven**, or with `local: true`. The card helps choose the settings to copy onto the oven, and runs a countdown, kept by the browser. It commands nothing, does not notify, and shows no measure, door or light, since it knows nothing of them.

```yaml
type: custom:bora-xbo-card
local: true
```

**Demonstration.** A simulated oven, in fast motion: a minute of cooking lasts a second.

```yaml
type: custom:bora-xbo-card
demo: true
```

**With entities of your choice**, from another integration or from helpers. All are optional; what has no entity is not shown.

```yaml
type: custom:bora-xbo-card
entities:
  phase: sensor.xbo_phase
  temperature: sensor.xbo_temperature
  target_temperature: number.xbo_temperature
  target_humidity: number.xbo_humidity
  start: button.xbo_start
phases: # states of the phase entity, when they differ from the card's
  Heating: preheating
```

Entities for `start` and `open_door` act on a real oven: check what yours do before putting them on a dashboard.

## Options

| Option           | Default     | Description                                            |
| ---------------- | ----------- | ------------------------------------------------------ |
| `name`           | `BORA X BO` | Title of the card                                      |
| `demo`           | `false`     | Simulate an oven; takes precedence over `entities`     |
| `device`         | the first oven | Device ID of the oven in the BORA One integration   |
| `local`          | `false`     | Settings and countdown only, even with an oven in Home Assistant |
| `entities`       |             | Takes precedence over the BORA One integration; see below                                              |
| `phases`         |             | Maps the states of `entities.phase` to the card's phases |
| `videos`         |             | Your own videos in place of the drawing; see below     |
| `cleaning_duration` | `243`    | Minutes an intensive cleaning takes, to estimate its end; `0` for no estimate |
| `power`          |             | Sensor of the oven's power, from your own meter (a smart plug, a clamp...) |
| `energy`         |             | Sensor of the energy it has used, a meter that only goes up; see below |
| `show_presets`   | `true`      | Show the manual's reference settings                   |
| `show_converter` | `true`      | Show the conversion from a conventional oven           |

### Consumption

The oven does not tell what it uses. With a meter on its line, the card shows its power, and what the programme under way, or the last one of the past 12 hours, has used:

```yaml
type: custom:bora-xbo-card
power: sensor.oven_power
energy: sensor.oven_energy
```

The energy of a programme needs the BORA One integration, which tells when it starts and ends, and Home Assistant's recorder. It is as precise as the meter: one that reports every minute may count up to a minute too much at either end.

### Your own videos

The card comes with its drawing only. If you have videos you may use, put them in Home Assistant's `www` folder and name them by what the oven is doing:

```yaml
type: custom:bora-xbo-card
videos:
  cleaning: /local/bora/cleaning.mp4
  steam: /local/bora/steam.mp4
```

A cooking goes by its climate (`hot_air`, `steam` or `grill`), or `cooking` for all three. The other names are the phases listed under `phase` below. Videos play without sound, in a loop. The drawing stays wherever a video is not given, does not load, or the system asks for reduced motion.

Files under `/local/` can be read without signing in by anyone who can reach your Home Assistant and knows their address.

### Entities

| Entity                                | Expected                                                        |
| ------------------------------------- | --------------------------------------------------------------- |
| `phase`                               | `off`, `idle`, `waiting`, `preheating`, `cooldown`, `cooking`, `extracting`, `door_open`, `done`, `cleaning`, `drying`, `paused`, `shutdown`, `error` or `released`. Without it, the phase is deduced from `door` and `remaining` |
| `program`                             | Name of the programme                                           |
| `temperature`, `humidity`, `core_temperature` | Measures                                                |
| `target_temperature`, `target_humidity`, `target_core_temperature` | `number` or `input_number`. A core temperature of 0 means none |
| `duration`                            | `number` or `input_number`, in minutes                          |
| `remaining`                           | A timer, a timestamp, or a duration with its unit (minutes without one) |
| `door`                                | `on` or `open` when open                                        |
| `light`                               | `light`, `switch` or `input_boolean`                            |
| `start`, `stop`, `steam_jet`          | `button`, `script`, `switch`...                                 |
| `open_door`, `open_door_now`          | The same, or a `cover`: after the extraction, or at once        |
| `cleaning_left`                       | Percentage left before the intensive cleaning                   |
| `filter_days`                         | Days left for the odour filter                                  |

## Where the figures come from

The [manual](https://content.bora.com/product-documentation/operating-and-installation-instructions/umim-xbo-fr.pdf) gives the temperature range (30 to 230 °C), the modes, the conversion table, the reference settings and the door's behaviour. The humidity steps come from a [retailer's product sheet](https://www.moebelplus.de/bora-x-bo-dampfbackofen-schwarz.html). Three are this card's own choice, for want of a published value: the 30 to 100 °C range of the core temperature, and the humidity set by **With humidity** (+40 %) and **Hot-air grill** (−100 %).

Not covered: the steps of the automatic programmes, the Eco mode and the multi-drawer.

## Installation

**HACS**: add this repository as a custom repository of type **Dashboard**, install **BORA X BO Card**, then reload the browser.

**Manual**: build the card (`npm ci && npm run build`) or take it from a release, copy `bora-xbo-card.js` into `config/www/`, then add `/local/bora-xbo-card.js` as a JavaScript module in **Settings > Dashboards > Resources**.

## Development

```bash
npm ci
npm test
npm run watch
python3 -m http.server 8765   # then http://localhost:8765/dev/index.html (#dark, #en, and #local, #demo, #connected, #automatic, #manual, #cleaning, #early, #drying, #cleaned, #shutdown, #off)
```

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/): release-please derives the version, the changelog and the release from them.
