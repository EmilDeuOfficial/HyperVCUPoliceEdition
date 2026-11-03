# Hyper VCU Police Edition

A DIY replacement vehicle controller for the Joyor T6E scooter - ESP32-S3 firmware that drives a VESC motor controller and keeps the original display and controls.

![Version](https://img.shields.io/badge/version-v1.2-brightgreen)
![Platform](https://img.shields.io/badge/platform-ESP32--S3-blue)
![Framework](https://img.shields.io/badge/framework-PlatformIO%20%2B%20Arduino-lightgrey)
![Scooter](https://img.shields.io/badge/scooter-Joyor%20T6E-orange)

> **Early development.** Many features are not yet fully implemented or tuned. Use at your own risk. Not every ESC combination is guaranteed to work.

---

## Features

- **Lights** - Front, rear, brake and indicators
- **Drive Modes** - 3 drive modes plus 3 additional "master" modes (Adult/Child modes...)
- **Per Mode Settings** - Max speed, max current, control mode (throttle or speed control) and zero start for every mode
- **Regen** - Configurable off-throttle and brake regen strength with ramp
- **Fingerprint Lock** - R503 reader locks the scooter until a valid finger is scanned
- **Master Finger** - Fingers with id below 10 enable the master modes
- **VESC Control** - Current, brake and speed control via UART, limits read directly from the VESC config
- **Battery Level** - Reads charge level from the original JBD BMS via BLE
- **Web Interface** - Settings app in plain HTML/CSS/JS over WiFi, connects to an existing AP or falls back to a standalone AP (password and hidden SSID supported)
- **Phone Dashboard** - Round speedometer plus 12 compact tiles (battery, range, power, consumption, voltage, temperatures and more) in portrait and landscape
- **Stock Button** - One click sets a drive mode to the behavior of the original T6E controller
- **Own Profiles** - Rename modes, add up to 6 own profiles and start them with freely built shortcuts (mode button, indicators, light, brake, walk, full throttle in any order)
- **6 Languages** - English, Deutsch, Español, Français, Русский, 中文
- **Custom Theme** - Accent, limit, background, card and text colors, with presets
- **Dashboard Layout** - Show or hide and reorder cards, speedometer size, columns, speed scale marks on or off, km/h or mph
- **Firmware Updates** - USB and OTA

---

## Requirements

- Joyor T6E scooter with original display and controls
- VESC based motor controller (firmware above V6.06, V7.0 recommended)
- Hyper VCU board ([hardware](hardware/README.md)) with ESP32-S3
- Optional: R503 fingerprint reader
- [PlatformIO](https://platformio.org) to build and flash the firmware

---

## Usage

### Setup

1. Update the VESC to a compatible firmware (above V6.06, V7.0 recommended)
2. Set up FOC, Hall sensors, calibration, wheel diameter (250mm) and motor poles (30) in the VESC tool
3. Test the motor with the VESC alone
4. **Disable the BMS** with the [JBD app](https://play.google.com/store/apps/details?id=com.jiabaida.little_elephant)
5. Connect lights, fingerprint reader, display, VESC and power
6. Connect the XT60 and enable the BMS again
7. Power on and connect to the web interface
8. Configure drive modes and fingerprints

> **NEVER connect or disconnect battery power while connected to the VESC or display.** Always disable the battery with the JBD app first to prevent sparking or fault currents.

### Web Interface

In standalone AP mode:

1. Connect to the WiFi `Hyper VCU`, default password `hypervcu`
2. Open `http://10.13.37.1` in a browser

Each drive mode has its own card with max current, max speed, current/speed control mode and a zero start switch. Changes apply immediately, **Save to flash** keeps them after a restart.

**Stock** on a mode card sets that mode to the original controller behavior: speed limited, the throttle sets the speed and the scooter needs a kick to start. The values are the built in defaults of the normal modes (`stockModes` in `vcu.h`).

**Names and own profiles:** Every mode can be renamed. The name also shows on the dashboard. Under **My profiles** you can add up to 6 own profiles with their own settings and a shortcut on the scooter.

**Shortcuts:** A shortcut is a list of steps. Every step is an input that is repeated 1 to 9 times, and you decide the order, the number of steps and whether an input is used at all. Available inputs:

| Input | Detected when |
|---|---|
| Mode button | The mode changes (any mode) |
| Switch to mode 1, 2 or 3 | The mode changes to that mode |
| Left or right indicator | The indicator is switched on |
| Headlight on or off | The light is switched on or off |
| Brake lever | The brake lever is pulled |
| Walk button | The walk button is pressed |
| Full throttle | The throttle goes to the end |

Example: mode button 4 times, then brake lever once. Every input must follow the previous one within the pause that is set under the shortcuts (default 1.5 s). A shortcut needs at least 3 inputs in total (at most 12) so it does not trigger by accident, and two shortcuts cannot be equal or the start or end of each other. A profile runs until the mode button is pressed again. The same shortcut once more also goes back to the normal mode.

The shortcut that toggles the master modes is also editable (default: mode button 3 times, then left indicator) and can be turned off by removing all steps. It only works without a fingerprint reader. With a fingerprint reader the shortcuts of own profiles only work in master mode, so they cannot be used to get around the lock or the child modes.

The T6E display sends no signal for the horn, so the horn cannot be a step.

Language and theme colors are under **System > Appearance**. They are stored in the browser of the device, not in the VCU, and also apply to the dashboard.

### Phone Dashboard

Open `http://10.13.37.1/dash.html` (or the **Open dashboard** button in the settings) on the phone and mount it on the handlebar. The layout follows the phone orientation:

- Speed with a light bar that fills up to the max speed of the active mode
- Battery charge, estimated range, power, consumption, motor and controller temperature
- Drive mode, master mode, zero start, lock, fault and indicator state

The range is the BMS energy left divided by the average consumption of the last few kilometers.

The speedometer has scale marks with numbers (in km/h or mph, matched to the max speed of the running profile) that make the arc easier to read. They can be switched off.

The indicators sit under the speed. Under **Dashboard** in the settings you can switch every card on or off, hide its extra info line (for example the Wh left under the range) or its bar, change their order, pick the number of columns and the size of the speedometer, and hide the indicators. **System > Appearance** switches between km/h and mph. These display settings are stored in the browser of the device.

### Try the Web Interface on a PC

Open `firmware/src/web/site/index.html` or `dash.html` directly in a browser. Outside the VCU the pages run on simulated data, so no hardware is needed. Adding `?demo` to the address forces the simulation.

### Controls

| Action | How |
|---|---|
| Toggle zero start | Hold brake, push throttle up quickly to 100% and release. The `!` icon appears |
| Reset zero start and master modes | Switch to drive mode 0 |

**With fingerprint reader**

- Unlock: scan any valid finger
- Enter master modes: scan a finger with id below 10
- Exit master modes: scan any non master finger

**Without fingerprint reader**

- Unlock: the scooter is unlocked on start
- Enter master modes: press the mode button 3 times quickly (max 0.5s between presses) in any non zero drive mode, then push the left indicator once within 3s
- Exit master modes: repeat the same sequence, or switch to drive mode 0

### Display

| Display | Meaning |
|---|---|
| `bt n` ("P menu") | Motor temperature |
| `!` symbol | Zero start or master mode active |
| Battery % | Battery level |
| Speed | Speed in km/h |

### Error Codes

Errors are bit masked, multiple can appear at once.

| Name | Code |
|---|---|
| VCUERR_LOCKED (fingerprint locked) | 0x01 |
| VCUERR_VESCNOK (VESC error or disconnected) | 0x10 |
| VCUERR_VESCTEMP (motor or MOSFET hot) | 0x20 |

---

## Connections

Colors of different clone Julet style connectors can differ!

### Joyor T6E Display Connector

Male side:

```
                     U - key
     U               1 -  48v_powon
 2       1           2 -  vbat
     6               3 -  gnd
 3       5           4 -  (uart 5V)
     4               5 -  (uart 3.3V DISP RX)
                     6 -  (brake low)
```

| Signal | Color (original Julet) |
|---|---|
| Powon | Blue |
| Vbat | Red |
| GND | Black |
| TX | Yellow |
| RX | Green |
| Brake | White |

### Motor Hall

Seen from the front of the motor side connector:

```
----()----
1|  2|  3|
4|  5|  6|
----------
1: Vcc
2: TEMP
3: GND
4: H3
5: H2
6: H1
```

### Enable Signal

Some ESCs have an enable pin on the comms connector that turns the ESC off (after a timeout) when pulled low.
The enable pin of the Hyper VCU is low when off and pulled via an optoisolator to VESC 3.3V when on to keep the ESC enabled.
Using this pin is optional and was tested on the MKESC 75100 V2 and MKESC 75200.

If this pin is not available but the ESC has push start with timeout, it is kept enabled by a UART keepalive signal.

### Kill Signal

AD2 can be used as a lock/unlock signal. It behaves like the enable pin but goes high (to VESC 3.3V) only after the VCU is unlocked (via fingerprint) and not immediately.

---

## T6E Protocol

UART between controller and display, 9600 baud, 20 byte frames every 50ms, XOR checksum over the first 19 bytes.

### Controller to Display

| Byte | Idle | Info | Note |
|---|---|---|---|
| 0 | 0x02 | start | |
| 1 | 0x14 | start2? | |
| 2 | 0x03 | start3? | |
| 3 | 0x00 | | |
| 4 | 0x00 | 0x20 `!` symbol | |
| 5 | 0x80 | Brake | Brake 0xA0 |
| 6 | 0x00 | | |
| 7 | 0x00 | | |
| 8 | 0x00 | speed high | |
| 9 | 0x00 | speed low in 0.1 km/h | 0-99 km/h |
| 10 | 0x00 | Battery in % | |
| 11 | 0x00 | | |
| 12 | 0x1E | | |
| 13 | 0x00 | errors | |
| 14 | 0x00 | | |
| 15 | 0x00 | BT_n cycle count | |
| 16 | 0x00 | | |
| 17 | 0x00 | | |
| 18 | 0x00 | Blinker pins | 0x1 left, 0x2 right |
| 19 | | CRC | |

### Display to Controller (5V)

| Byte | Idle | Info | Note |
|---|---|---|---|
| 0 | 0x01 | | |
| 1 | 0x14 | | |
| 2 | 0x03 | | |
| 3 | 0x00 | | |
| 4 | 0x00 | Speed mode 0 | Mode 1 = 5, Mode 2 = 10, Mode 3 = 15 |
| 5 | 0xC0 | Flags | Walk 0xE1 (225), Headlight 0xE0 (224) |
| 6-11 | 0x00 | | |
| 12 | 0x14 | | |
| 13 | 0x1E | | |
| 14, 15 | 0x00 | | |
| 16 | 0x00 | throttle high | Max value 1000 |
| 17 | 0x00 | throttle low | |
| 18 | 0x00 | Blinker | 0x1 left, 0x2 right |
| 19 | | CRC | |

---

## File Structure

```
firmware/
  platformio.ini            <- build environments (USB and OTA)
  scripts/
    build_info.py           <- writes the git revision and build date before every build
    ota_upload.py           <- OTA upload script
  src/
    main.cpp                <- setup and task start
    config/
      pins.h                <- pin mapping
      version.h             <- version number, edition and build info
    vcu/
      vcu.h, vcu.cpp       <- motor control, drive modes, lights, locking, range
    display/
      t6e.h, t6e.cpp        <- Joyor T6E display protocol
    bms/
      jbd_bms.h, .cpp       <- JBD BMS over BLE
      jbd_bms_data.h, .cpp  <- JBD BMS data structures
    fingerprint/
      fingerprint.h, .cpp   <- R503 fingerprint reader
    web/
      web_ui.h, web_ui.cpp  <- WiFi, web server and JSON API
      site/
        index.html          <- settings app
        config.js           <- settings app logic
        dash.html           <- phone dashboard
        dash.js             <- phone dashboard logic
        style.css           <- shared styles
        common.js           <- shared helpers, theme and demo data
        i18n.js             <- translations (6 languages)
hardware/
  README.md                 <- hardware notes
  v1.1/                     <- board v1.1 notes and schematic
  v1.3/                     <- board v1.3 notes and schematic
LICENSE                     <- GPL-3.0
README.md
```

The files in `firmware/src/web/site` are embedded into the firmware at build time.

---

## Building

```
cd firmware
pio run -e esp32s3_usb -t upload
```

OTA update (VCU reachable as `hypervcu.internal`):

```
pio run -e esp32s3_ota -t upload
```

---

## Versioning

Hyper VCU Police Edition has its own version numbers, independent of the upstream project ([Ultrawipf/hypervcu](https://github.com/Ultrawipf/hypervcu)). This edition started at **1.0** on top of upstream 0.1.10.

Scheme `MAJOR.MINOR`:

| Part | Changes when |
|---|---|
| MAJOR | Incompatible change, for example a settings layout that has to be configured again |
| MINOR | Every other release: new features and bug fixes |

The number lives in one place, `firmware/src/config/version.h`. The web interface shows it under **System > Firmware** together with the git revision and the build date (`1.2`, build `ab543e8`, `2026-11-03`). A revision ending in `-dirty` means the build contained uncommitted changes.

To release:

1. Change `VERSION_MAJOR` and `VERSION_MINOR` in `version.h`
2. Add an entry to the changelog below
3. Commit and tag it: `git tag v1.3`

---

## Changelog

### v1.2
- Speedometer: scale marks with numbers inside the bar (km/h or mph, matched to the max speed of the running profile), can be switched off in the settings
- Speedometer: the tip of the bar is exactly at the speed on the scale and the bar follows the speed smoothly. The data is fetched every 0.25 s
- Marks under the colored bar get a soft shade of its color, round ends on all marks
- Indicator arrows with rounded corners
- Cards: the extra info line and the bar can be hidden per card. Battery and throttle bars are round and use the accent color

### v1.1
- Rename every drive mode, the name shows on the dashboard
- Add up to 6 own profiles with their own settings
- Freely built shortcuts for own profiles and for the master modes: mode button, switching to a mode, indicators, light, brake lever, walk button and full throttle, in any order, with a configurable pause and conflict check
- The master mode shortcut is editable and can be turned off
- Dashboard: "Max" label under the speedometer, card content centered and scaled with the card size, profile name in the top chip
- Settings: tabs wrap on phones so System is always visible

### v1.0 - Police Edition
First release with its own version numbering. Based on upstream 0.1.10.
- Master modes without fingerprint reader are entered with 3 fast mode button presses followed by the left indicator (replaces the walk mode trigger)
- New web interface in HTML/CSS/JS (replaces ESPUI) with a per mode zero start switch, grouped settings, live status, WiFi and fingerprint pages
- Stock button per drive mode to restore the original controller behavior
- New phone dashboard for portrait and landscape: round speedometer and 12 compact tiles
- Range estimate from the BMS energy and the recent consumption
- 6 languages, a customizable color theme, km/h or mph and a configurable dashboard layout (cards on/off, order, size)
- Own version numbers with build info (git revision and date)
- Restructured source tree into modules

### Upstream history
- 0.1.10: Fixed VESC config sometimes not being read when started after the VCU
- 0.1.9: Fixed initial unsaved drive mode flags, fixed fingerprint glitches without a reader

---

## License

GPL-3.0 - see [LICENSE](LICENSE).

Based on [Ultrawipf/hypervcu](https://github.com/Ultrawipf/hypervcu).
