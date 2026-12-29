# Hyper VCU Police Edition

A DIY replacement vehicle controller for the Joyor T6E scooter - ESP32-S3 firmware that drives a VESC motor controller and keeps the original display and controls.

> **This is a fork of [HyperVCU](https://github.com/Ultrawipf/hypervcu) by Ultrawipf**, started at upstream version 0.1.10. It is not the original project. For the original firmware and hardware, use the upstream repository.

![Version](https://img.shields.io/badge/version-v1.6-brightgreen)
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
- **Phone Dashboard** - Round speedometer plus 14 compact tiles (battery, range, power, consumption, voltage, temperatures, trip and more) in portrait and landscape
- **Trip and Odometer** - Distance, riding time, average and top speed and energy of the current trip, plus a total distance. Stored in flash while the scooter stands
- **Warnings** - Dashboard warnings for motor, controller and battery temperature, low charge or range, battery cell imbalance and controller faults, with your own limits, vibration and beep (no speed warning)
- **Cell Voltages** - Every battery cell as a bar with the lowest and highest cell marked
- **Backup** - Export and import all settings of the VCU and of the app as one file
- **Throttle Curve and Ramp** - Per mode: how the throttle lever turns into power (soft to sharp) and how fast the power builds up
- **Theft Alarm** - While locked, the lights flash when the wheel turns, and an open dashboard warns the phone. Sensitivity and duration are adjustable
- **Finger Profiles** - A regular finger can start one of your own profiles, for example a low speed limit for a child
- **Valet Mode** - Caps speed and current for everybody when you lend the scooter. Stays on after a restart, a master finger or the web interface ends it
- **Field Weakening Switch** - Per gear: field weakening on (as set in the VESC) or off (the gear stays just below its start)
- **Speedometer Value** - Choose what the big number and the ring of the speedometer show: speed, power, battery, range, temperatures, voltage or current. The ring uses the unit and the scale of that value
- **Screen Off** - A button in the settings and on the dashboard darkens the original Joyor display. The throttle and buttons keep working
- **Cruise Control** - Hold the throttle steady and the scooter keeps the speed. Off by default
- **Diagnosis** - Health check, system data, VESC fault names and an event log with a report you can copy
- **Update Check** - Shows when a newer release is on GitHub
- **Home Screen App** - Manifest and icons so the dashboard opens full screen from the home screen
- **Stock Button** - One click sets a drive mode to the behavior of the original T6E controller
- **Own Profiles** - Rename modes, add up to 6 own profiles, each with 3 gears, and start them with freely built shortcuts (mode button, indicators, light, brake, walk, full throttle in any order)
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

**Names and own profiles:** Every mode can be renamed. The name also shows on the dashboard. Under **My profiles** you can add up to 6 own profiles. Every profile has a name, a shortcut on the scooter and 3 gears with their own settings and names; the mode button (1 to 3) picks the gear, like in the built in modes. The three groups above the cards (Normal profile, Master profile, My profiles) can be renamed with the **Rename** button.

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

Example: mode button 4 times, then brake lever once. Every input must follow the previous one within the pause that is set under the shortcuts (default 1.5 s). A shortcut needs at least 3 inputs in total (at most 12) so it does not trigger by accident, and two shortcuts cannot be equal or the start or end of each other. A profile stays active while the mode button picks its gear. It ends when the same shortcut is used again, when the mode button is turned off or when a finger is read.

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

### Trip, Warnings and Cells

**Trip:** The trip counts distance, riding time, net energy (regeneration is subtracted) and the top speed. The odometer counts all distance. A value set in the web interface waits for a confirmation on the scooter: pull the brake lever 3 times, then switch on the left indicator, within 30 seconds. Both are written to flash only while the scooter stands and at most once a minute, so the last minute of a ride can be lost when the power is cut. Tap the **Trip** card on the dashboard for the details and to reset the trip. **Status > Trip** in the settings also lets you set the odometer, for example to match the value of your old display.

**Warnings:** The dashboard shows a pill for every active warning (red for serious ones). A warning appears after the value was beyond its limit for 1.5 s and goes away once it is a small margin inside the limit again. Tap a pill to dismiss it until the value is normal again. Limits and the vibration and beep switches are under **Dashboard > Warnings** and are stored in the browser of the device. There is no warning for high speed.

| Warning | Default limit | Red at |
|---|---|---|
| Motor temperature | 80 °C | limit + 10 |
| Controller temperature | 80 °C | limit + 10 |
| Battery temperature | 50 °C | limit + 10 |
| Charge | 15 % | half of the limit |
| Range | 3 km | half of the limit |
| Cell difference | 100 mV | twice the limit |
| Lowest cell | 3.00 V | limit - 0.2 V |
| Highest cell | 4.25 V | limit + 0.1 V |
| Controller fault, controller not connected | always on | always red |

Vibration needs a phone and browser that support it. The beep needs one tap on the dashboard first, which browsers require before they play sound.

**Cells:** The **Cell spread** card on the dashboard opens a list with every cell. The same list is under **Status > Battery**.

### Throttle Curve and Ramp

Every drive mode and every own profile has a **Throttle curve** (slider with a plot) and a **Throttle ramp**. The curve shapes the throttle input before it becomes motor current (or target speed in speed control mode): the exponent is `2^(curve/100)`, so 0 is linear, soft values (up to 100 %) keep the power low at the start and give it late, sharp values (down to -100 %) give a lot of power early. The ramp limits how fast the throttle may rise, in seconds from 0 to full. Releasing the throttle is never delayed, and the ramp starts again after braking. Both default to 0 (off), which is the old behavior. The **Stock** button also resets them.

### Theft Alarm

With a fingerprint reader the scooter is locked until a finger is scanned. While it is locked, the VCU watches the wheel speed. When the wheel turns faster than the set trigger speed (default 0.5 km/h), the headlight, brake light, rear light and indicators flash fast for the set time (default 15 s after the last movement). The event is written to the event log. An open dashboard (the phone must reach the VCU over WiFi) shows a red theft alarm warning and can vibrate or beep, switchable under **Dashboard > Warnings**. **Fingerprint > Theft alarm** has the switch, the trigger speed, the duration and a test button. There is no siren: the VCU has no buzzer output.

### Finger Profiles

Under **Fingerprint > Finger profiles** a regular finger (slot 10 and up) can be linked to one of your own profiles (up to 8 rules). When that finger unlocks the scooter, the profile is used for every position of the mode button until another finger is read. Use it for a child: give the profile a low max speed and max current. A master finger (slot 0 to 9) ignores the rules and uses the master modes as before. Shortcuts of own profiles still need a master finger, so a regular finger cannot leave its profile. A wrong finger read does not change the profile. Deleting a profile removes its rules.

### Valet Mode

**Fingerprint > Valet mode** caps the speed and the motor current of every mode, for example when you lend the scooter. The dashboard shows a chip and the speedometer scale follows the limit. The state is stored at once and survives a restart. A master finger or the switch in the web interface ends it (without a fingerprint reader the master shortcut counts as a master finger). The limits are saved with **Save to flash** like other settings.

### Speedometer Value and Peak Power

The **Power** card shows the highest battery power since the last trip reset (or start) in a small line below the value. **Settings > Dashboard > Speedometer value** chooses exactly one value for the big number and the ring: speed (default), power, battery, range, motor, controller or battery temperature, voltage or phase current. The ring and its scale use the unit of that value: speed up to the mode limit, power up to the mode current times the voltage, battery 0 to 100 %, temperatures up to 125 % of the limit (battery temperature 60 C), voltage and range up to a round number above the full battery value, phase current up to the mode current. Battery and range turn to the limit color when they get low. The big number gets smaller with every digit (from 100, from 1000 and from 10000) so it stays inside the scale numbers. If the value goes beyond the scale, the scale grows to the next round number (a peak of 1340 W changes 1000 W to 1500 W) and goes back after the value stayed well below it for a minute. The choice is stored in the browser and is part of the backup.

### Police Mode

A shortcut on the scooter (default: brake lever 3 times, then right indicator) switches the screen of the display on and limits every gear to 20 km/h with the settings of the normal gears, so the acceleration is the normal one. Cruise control is off while it runs. The same shortcut ends it and brings back the previous gear profile and screen state. It works for every rider because it only restricts, and it ends with a restart of the VCU. The shortcut is editable under **Drive modes > Normal profile**; removing all steps turns it off. It does not make a modified scooter road legal: the operating permit and the insurance are lost by the conversion, whatever mode is active.

### Screen Off

The button **Turn screen off** (Status tab, Joyor screen) and the monitor button on the dashboard stop the VCU from sending data frames to the original Joyor display, so its screen stays dark. Reading the throttle and the buttons of the display goes on, so riding, lights and modes work as before. The state is stored at once and survives a restart. Turn the screen on again with the same button. This was not tested on a real display: if the display shows an error or a dim idle screen instead of staying dark when it gets no data, please report it.

### Field Weakening per Gear

Every gear (the built in modes and the gears of own profiles) has a **Field weakening** switch. On is the default and changes nothing: the VESC uses field weakening as set up in the VESC Tool. Off limits the max duty of the VESC to 98 % of its field weakening start duty while that gear is running, so the gear never enters field weakening (the top speed stays at the base speed of the motor). The VCU sends this as a temporary VESC setting (`COMM_SET_MCCONF_TEMP`, nothing is written to the VESC flash, a restart of the VESC drops it and the VCU sends it again) and repeats it every 5 s. It needs FOC and a field weakening current in the VESC config. Otherwise the switch has no effect and the Drive modes tab says so. Field weakening itself is still set up in the VESC Tool, the VCU only switches it per gear.

### Cruise Control

**Drive modes > Cruise control** (off by default). When the throttle stays steady (within 4 %) for the hold time (default 3 s) and the speed is above the minimum (default 8 km/h), the VCU keeps that speed (at most 97 % of the mode limit) with a small controller that only drives, it never brakes. The dashboard shows the target speed. Cruise control ends when the brake lever is pulled, when the throttle changes by more than 12 %, when the speed drops 6 km/h below the target, in walk mode and when the VESC connection is lost. The controller gains are fixed in the firmware (1.5 A per km/h and 1 A per km/h and second) and were not tested on a real scooter yet: try it on an empty road first.

### Diagnosis

The **Diagnosis** tab shows a health check (motor controller, VESC fault with its name, BMS, display link, fingerprint reader, free memory, reason of the last start), system data (uptime, chip, memory, chip temperature, WiFi), VESC data and an event log with the last 40 events: start, connections gained or lost, faults, temperature warnings, lock and unlock, alarms and saved settings. **Copy report** puts everything into one text for bug reports. The page updates every 2 seconds while it is open.

### Update Check

**System > Update check** asks the GitHub API for the latest release and compares it with the installed version. A hint appears at the top when a newer one exists, with the release notes, a download link for the `.bin` and a link to the release page. Upload the file with the updater under **System > Firmware update**. The check runs in the browser, so the phone needs internet, which the VCU access point does not provide. It works when the VCU joined your home WiFi or when you open the settings over a connection with internet. It runs at most once a day and can be switched off. It only finds releases while the repository is public.

### Backup

**System > Backup** exports one JSON file with the drive modes, names, own profiles and shortcuts, throttle curves and ramps, the theft alarm, the shortcut pause, regen values and speed controller tuning, plus the app settings (theme, language, units, dashboard layout, warnings). WiFi passwords, fingerprints, the odometer and the trip are not part of it. Import applies the values live and shows the save bar, so **Save to flash** keeps them.

### Home Screen

The pages carry a web app manifest and icons, so the dashboard can be added to the home screen and opens without the browser bars. The VCU is served over plain HTTP, which browsers do not accept as an installable app and for service workers, so there is no offline mode and the install prompt may not appear. Adding it manually to the home screen works on iPhone (Share > Add to Home Screen) and gives the full screen view there.

### Try the Web Interface on a PC

Open `firmware/src/web/site/index.html` or `dash.html` directly in a browser. Outside the VCU the pages run on simulated data, so no hardware is needed. Adding `?demo` to the address forces the simulation, `?demo&warn` also simulates a hot motor and an unbalanced cell. Start a local server (`python -m http.server` in that folder) if the browser blocks the scripts from `file://`.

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
    make_icons.py           <- draws the PNG icons of the web app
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
        manifest.webmanifest <- home screen app manifest
        *.png               <- app icons
hardware/
  README.md                 <- hardware notes
  v1.1/                     <- board v1.1 notes and schematic
  v1.3/                     <- board v1.3 notes and schematic
LICENSE                     <- GPL-3.0
README.md
```

The files in `firmware/src/web/site` are embedded into the firmware at build time (text files with `embed_txtfiles`, the PNG icons with `embed_files`).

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

The number lives in one place, `firmware/src/config/version.h`. The web interface shows it under **System > Firmware** together with the git revision and the build date (`1.6`, build `ab543e8`, `2026-11-03`). A revision ending in `-dirty` means the build contained uncommitted changes.

To release:

1. Change `VERSION_MAJOR` and `VERSION_MINOR` in `version.h`
2. Add an entry to the changelog below
3. Commit and tag it: `git tag v1.7`

---

## Changelog

### v1.6
- Cleaner web interface: the long explanations are gone, pill shaped tabs and buttons, softer cards and short transitions. The explanations stay in this README
- Own color picker, styled dropdowns, number arrows and sliders. Text on a bright accent color is dark now, so it stays readable
- Fix: uneven spacing in the backup card and the diagnosis button row
- A new odometer value only counts after a shortcut on the scooter (brake lever 3 times, then left indicator) within 30 s. `POST /api/odo` with a negative value cancels, `odoPend` and `odoLeft` in `/api/state`
- Police mode: a shortcut switches the screen on and limits every gear to 20 km/h with the normal gears (`police_combo` setting, `police` in `/api/state`)

### v1.5
- Power card: the peak power since the last trip reset in a small line below the value. The line with the battery current is gone
- Speedometer value: the big number and the ring show one value that is chosen in the dashboard settings (speed, power, battery, range, motor, controller and battery temperature, voltage, phase current). The ring uses the unit and the scale of that value, the scale grows to the next round number when the value goes beyond it and returns after a minute
- The big number and the scale numbers get smaller with every digit (from 100, 1000 and 10000), so they stay inside the ring
- Button in the settings (Status tab) and on the dashboard that darkens the original Joyor display. The VCU stops sending data to it, the throttle and buttons keep working. Not tested on a real display
- `pkw`, `maxA` and `dispOff` in `/api/state`, `display_off` setting

### v1.4
- Every own profile has 3 gears (mode button 1 to 3) with their own limits, curve, ramp and name. Settings of older versions are copied into all 3 gears. The dashboard shows the profile and the gear, for example "Sport, Gang 2"
- The title of the web interface is Hyper VCU Police Edition
- Finger profiles: a regular finger starts one of your own profiles (for example a child profile with a speed limit)
- Valet mode with its own max speed and current, switched in the web interface or ended by a master finger
- Cruise control: hold the throttle steady to keep the speed
- Field weakening switch per gear (on = as set in the VESC, off = the gear stays below the start of field weakening, sent as a temporary VESC setting)
- The three profile groups are called Normal profile, Master profile and My profiles and can be renamed (stored on the device, part of the backup). German calls the built in modes Gang 1 to 3
- The shortcut cards (master modes and own profiles) use the whole width of the page
- Fix: all tabs, segmented buttons (including the 3 gears of a profile) and buttons have the same font weight, so the selected or highlighted one no longer changes its width and pushes the others
- The Apply button of the odometer turns into the accent color as soon as the number is changed, and there is more space above it
- The brake light flashes (about 4 Hz) while the brake lever is pulled, it used to stay on. This is a guess at the pattern of the original controller
- Status: the motor and controller temperature no longer show the warning limit
- Fix: the throttle curve plot is smooth for sharp curves
- Fix: spacing between the cards on the Fingerprint tab
- Event log: every finger read is logged
- `c<slot>_<gear>_<field>` settings for the gears of own profiles (`c<slot>_name`, `_en` and `_combo` stay per profile), `gname` in `/api/state`, `fw` field of every gear (`m<set>_<mode>_fw`, `c<slot>_<gear>_fw`), `fwOk` and `fwLim` in `/api/state`, `valet_on`, `valet_spd`, `valet_cur`, `cruise_en`, `cruise_hold`, `cruise_min` and `fmap` settings, `valet`, `cruise` and `fprof` in `/api/state`, backup includes the new settings

### v1.3
- Trip counter and odometer: distance, riding time, average and top speed, energy and consumption. Stored in flash while standing, trip reset and odometer setting in the app
- Dashboard: new Trip and Odometer cards, a tap on the Trip card opens the details with reset
- Warnings on the dashboard for motor, controller and battery temperature, low charge and range, cell imbalance, weak or high cells and controller faults. Own limits, vibration and beep, tap to dismiss. No speed warning
- Cell voltages: all cells as bars with the lowest and highest marked, on the dashboard (tap the Cell spread card) and in Status
- Backup: export and import of the VCU settings and the app settings as one file
- Manifest and icons so the dashboard can be added to the home screen
- Throttle curve and throttle ramp per drive mode and profile
- Theft alarm with trigger speed, duration and test button; the dashboard shows it as a warning
- Diagnosis tab: health check, VESC fault names, system data, event log and a copyable report
- Update check against the latest GitHub release
- `GET /api/diag`, `POST /api/alarm/test`, `alarm_en`, `alarm_spd`, `alarm_dur`, `crv` and `rmp` settings, `alarm` and `alarms` in `/api/state`
- `/api/state` also returns `odo`, `trkm`, `trwh`, `trs` and `trmax`, new `POST /api/trip/reset` and `POST /api/odo`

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
