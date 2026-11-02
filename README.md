# Hyper VCU

A DIY replacement vehicle controller for the Joyor T6E scooter - ESP32-S3 firmware that drives a VESC motor controller and keeps the original display and controls.

![Version](https://img.shields.io/badge/version-v0.1.10-brightgreen)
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
- **Web Interface** - ESPUI based configuration over WiFi, connects to an existing AP or falls back to a standalone AP (password and hidden SSID supported)
- **Firmware Updates** - USB and OTA

---

## Requirements

- Joyor T6E scooter with original display and controls
- VESC based motor controller (firmware above V6.06, V7.0 recommended)
- Hyper VCU board ([Hardware](Hardware/README.md)) with ESP32-S3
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

Each drive mode has its own card with max current, max speed, current/speed control mode and a zero start switch. Press **Save** to store the settings.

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

## Screenshots

![Drive page](doc/img/drivepage.png)
![Mode page](doc/img/modepage.png)
![System page](doc/img/syspage.png)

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
Firmware\
  platformio.ini         <- build environments (USB and OTA)
  include\
    pins.h               <- pin mapping and version
    vcu.h                <- drive modes, VCU and display interface
    t6e.h                <- Joyor T6E display protocol
    ui.h                 <- web interface
    fingerprint.h        <- R503 fingerprint reader
    jbd_bms.h            <- JBD BMS over BLE
  src\
    main.cpp             <- setup and task start
    vcu.cpp              <- motor control, lights, locking
    t6e.cpp              <- display communication
    ui.cpp               <- ESPUI web interface and WiFi
    fingerprint.cpp
    jbd_bms.cpp
Hardware\
  V1.1\                  <- board V1.1 notes and schematic
  V1.3\                  <- board V1.3 notes, known errors and schematic
VESC Configs\
  MKS_75100_V2\          <- VESC motor and app config
doc\img\                 <- screenshots
```

---

## Building

```
cd Firmware
pio run -e esp32s3_usb -t upload
```

OTA update (VCU reachable as `hypervcu.internal`):

```
pio run -e esp32s3_ota -t upload
```

---

## Changelog

### v0.1.10
- Master modes without fingerprint reader are now entered with 3 fast mode button presses followed by the left indicator (replaces the walk mode trigger)
- Web interface: one card per drive mode, per mode zero start switch with clearer label, modes numbered 1-3, grouped PID and regen settings, master and zero start state on the status page
- Fixed VESC config sometimes not being read when started after the VCU

### v0.1.9
- Fixed initial unsaved drive mode flags
- Fixed fingerprint glitches when no fingerprint reader is connected

---

## License

GPL-3.0 - see [LICENSE](LICENSE).

Based on [Ultrawipf/hypervcu](https://github.com/Ultrawipf/hypervcu).
