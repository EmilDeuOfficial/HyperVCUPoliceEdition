#ifndef vcu_H_
#define vcu_H_
#include "Arduino.h"
#include "bms/jbd_bms.h"
#include "VescUart.h"
#include "config/pins.h"
#include "fingerprint/fingerprint.h"


#define VCUERR_LOCKED 0x01
#define VCUERR_DISCONNECTED 0x06
#define VCUERR_VESCNOK 0x10
#define VCUERR_VESCTEMP 0x20

// Interface for scooter/bike screens
class VehicleControls{
public:
    struct DisplayState{
        float speedkmh;
        float batterypct;
        bool light;
        bool brake;
        uint8_t indicators;
        bool warning;
        uint8_t errors;
        uint8_t bt_n;
    };

    struct ControlState{
        float throttle = 0;    // Range 0 - 1.0, interpolated
        float throttleRaw = 0; // Range 0 - 1.0, last parsed value
        uint8_t mode = 0;
        uint8_t specialmode = 0; // walk mode
        uint8_t indicators = 0;
        uint8_t light = 0;
        uint8_t brake = 0;
        bool connected = false;
    };

    VehicleControls();
    static TaskHandle_t* taskHandle;
    static VehicleControls* instance;
    
    static void run();
    static void taskFuncStatic(void * pvParameters);

    virtual bool setup();

    virtual ControlState getControls() = 0;
    virtual BMS* getBMS(){return nullptr;};

    DisplayState currentDisplay;
    // true: no frames are sent to the display, so its screen stays dark. Reading the throttle and buttons goes on.
    volatile bool displayBlank = false;
protected:
    virtual void task(void * pvParameters);
    ControlState currentControls;
    
};



class VCU{
public:
    static constexpr TickType_t interval = 10;
    struct LightEffect{ // todo general effects
        uint8_t counter = 0;
        uint8_t period = 0;
    };
    struct LightState{
        bool overrideLights = false;

        uint8_t front = false;
        uint8_t rear = false;
        uint8_t brake = false;
        uint8_t indl = false;
        uint8_t indr = false;
        // fx counters?

        uint8_t indicatorPeriod = 333 / interval;
        uint32_t indicatorCounter = 0;
    };

    // A shortcut is a short list of steps. Every step is an input that is repeated count times,
    // for example "mode button 3 times, then left indicator 1 time".
    static constexpr uint8_t SHORTCUT_MAX_STEPS = 6;
    enum StepType : uint8_t {
        STEP_MODE_ANY = 1, // Any change of the mode button
        STEP_MODE_1,       // Switching to mode 1, 2 or 3
        STEP_MODE_2,
        STEP_MODE_3,
        STEP_LEFT,         // Left indicator switched on
        STEP_RIGHT,
        STEP_LIGHT,        // Headlight switched on or off
        STEP_BRAKE,        // Brake lever pulled
        STEP_WALK,         // Walk button pressed
        STEP_THROTTLE,     // Full throttle
        STEP_LAST = STEP_THROTTLE
    };
    struct Shortcut{
        uint8_t len;                       // Number of steps, 0 = no shortcut
        uint8_t type[SHORTCUT_MAX_STEPS];  // StepType
        uint8_t count[SHORTCUT_MAX_STEPS]; // How often the input is repeated
    };

    struct DriveMode{
        float maxCurrent;
        float maxSpeed;
        bool currentMode;
        bool zeroStart; // Zerostart active immediately
        // No default member initializers: the built in modes below are initialized as an aggregate
        char name[24];          // Own name. Empty uses the default name of the web interface
        bool enabled;           // Custom profiles only: false means the slot is unused
        Shortcut combo;         // Custom profiles only: the shortcut that starts the profile
        float throttleCurve;    // -1 (sharp, full power early) .. 0 (linear) .. +1 (soft, power builds up late)
        float throttleRamp;     // Seconds the throttle needs to go from 0 to full. 0 = no ramp
        bool fwOff;             // true keeps this mode below the start of field weakening. false (default) leaves it to the VESC.
    };

    // Short history of what happened (connections, faults, lock, alarm) for the diagnosis page
    struct LogEntry{
        uint32_t sec;   // Seconds since start
        char text[44];
    };
    static constexpr uint8_t LOG_SIZE = 40;
    void logEvent(const char* format, ...) __attribute__((format(printf, 2, 3)));
    uint8_t copyLog(LogEntry* out, uint8_t max); // Oldest first, returns the number of entries
    static const char* resetReasonText();        // Why the ESP32 started

    VCU(VehicleControls& controls,FingerprintReader* fingerprint = nullptr);
    // ~VCU();
    static TaskHandle_t* taskHandle;
    static VCU* instance;
    
    static void run();
    static void taskFuncStatic(void * pvParameters);

    bool setupVesc();

    void updateLights();
    void updateDisplayState();
    // void setLights();
    void updateMotor();
    float updateSpeedScale(float wheelDiam,int poles);
    void updateBrakeCurrent(float targetCurrent);
    void updateCurrent(float current);

    void setLocked(bool locked);
    void changeDriveMode(DriveMode* mode);
    // Records an input of the rider and starts a profile when the recent inputs match its shortcut
    void pushInput(uint8_t type, uint8_t arg, VehicleControls::ControlState& controls);
    void activateCustom(uint8_t slot, VehicleControls::ControlState& controls, bool noFingerprint);
    bool shortcutMatches(const Shortcut& s);
    // "3:3,5:1" means step type 3 three times, then step type 5 once. An empty text is no shortcut.
    static bool parseShortcut(const char* text, Shortcut& out);
    static String shortcutToString(const Shortcut& s);
    // Copies a name without cutting a UTF-8 character in half. Control characters are dropped.
    static void setProfileName(char* dst, const char* src);
    void updateDriveMode(VehicleControls::ControlState& newControls,uint8_t submode = 0);

    void saveSettings();
    void loadSettings();

    bool running = false;
    bool vescOk = false;
    bool locked = false;
    uint32_t lastVescRetry = 0;

    float brakeCurrent = 0;
    float offThrottleBrake = 0;
    float lockCurrent = 15;
    float minCurrent = 0.0f; // Minimum current when coasting with throttle >0

    float speedPIDscale = 0.01;
    float lastSpeed = 0;
    float lastCurrent = 0; // Previous requested motor current
    float speedP = 160, speedI = 2, speedD = 50;
    double speedPv = 0, speedIv = 0, speedDv = 0;
    double speedIlim = 500,speedIlimneg = -100;

    void fpCb(int finger);

    static constexpr uint8_t NUMDRIVEMODES = 3;
    static constexpr uint8_t NUMDRIVESUBMODES = 2;
    static constexpr uint8_t NUMCUSTOMPROFILES = 6; // Own profiles that are started with a shortcut
    static constexpr uint8_t COMBO_MIN_INPUTS = 3;  // Fewer inputs in total would trigger by accident
    static constexpr uint8_t COMBO_MAX_INPUTS = 12;

    bool masterMode = false;
    bool zerostart = false; // Zerostart override
    float minspeed = 2.0f; // Min non-zerostart speed. Also considered idle when below this speed. 
    // Theft alarm: while locked, the lights flash when the wheel turns faster than alarmSpeedKmh
    bool alarmEnabled = true;
    float alarmSpeedKmh = 0.5f;
    uint16_t alarmSeconds = 15;  // How long the alarm lasts after the last movement
    bool alarmActive = false;
    uint32_t alarmCount = 0;     // Alarms since start
    void startAlarmTest();

    // Finger rules: a regular finger (slot 10 and up) can start one of the own profiles. The profile stays
    // active for every mode button position until another finger is read. Master fingers (slot 0 to 9) ignore the rules.
    static constexpr uint8_t FINGER_MAP_SIZE = 8;
    struct FingerRule{
        uint16_t id;     // Fingerprint slot
        uint8_t profile; // Own profile (index in customModes)
    };
    FingerRule fingerMap[FINGER_MAP_SIZE];
    uint8_t fingerMapCount = 0;
    int8_t fingerProfile = -1;  // Own profile of the finger that unlocked last, -1 none
    // "12:0,13:2" means finger 12 starts own profile 0 and finger 13 own profile 2. Returns false for invalid text.
    bool setFingerMap(const char* text);
    String fingerMapToString();
    void dropFingerRules(uint8_t profile); // A removed profile must not stay in the rules

    // Valet mode: speed and current are capped for everybody. It stays after a restart and only the web
    // interface or a master finger ends it.
    bool valetActive = false;
    float valetSpeedKmh = 15;
    float valetMaxCurrent = 25;
    void setValet(bool on);

    // Cruise control: the throttle held steady for cruiseHoldS seconds above cruiseMinKmh keeps the speed.
    // The brake lever or any change of the throttle ends it.
    bool cruiseEnabled = false;
    float cruiseHoldS = 3;
    float cruiseMinKmh = 8;
    float getCruiseKmh(){ return cruiseSpeed; } // 0 = not active
    bool fwAvailable = false;                   // The VESC runs FOC with field weakening set up, so the switch of a gear has an effect
    bool isFwLimited(){ return fwApplied == 0; }

    float curBrakeA = 0;
    float brakeRamp = 15; // in A/s
    float curCurrent = 0;

    const uint8_t currentSmoothing = 1; // Average this many old samples into the new current when ramping up only


    DriveMode driveModes[NUMDRIVESUBMODES][NUMDRIVEMODES] = { // Make define length. driveMode is mode -1. Mode 0 is off.
        {
            {
                .maxCurrent = 20,
                .maxSpeed = 10,
                .currentMode = false,
                .zeroStart = false
            },
            {
                .maxCurrent = 30,
                .maxSpeed = 15,
                .currentMode = false,
                .zeroStart = false
            },
            {
                .maxCurrent = 35,
                .maxSpeed = 21,
                .currentMode = false,
                .zeroStart = false
            }
        },
        {
            {
                .maxCurrent = 20,
                .maxSpeed = 21,
                .currentMode = true,
                .zeroStart = true
            },
            {
                .maxCurrent = 35,
                .maxSpeed = 21,
                .currentMode = true,
                .zeroStart = true
            },
            {
                .maxCurrent = 50,
                .maxSpeed = 40,
                .currentMode = true,
                .zeroStart = true
            }
        }
    };
    DriveMode* curDriveMode = nullptr;

    // Settings that make a mode behave like the original T6E controller: speed limited modes
    // where the throttle sets the speed and the scooter needs a kick to start. Copied from the
    // built in defaults of the normal modes before any saved setting is loaded.
    DriveMode stockModes[NUMDRIVEMODES];

    // Own profiles. Every profile has 3 gears like the built in modes: the mode button picks the gear.
    // A profile runs after its shortcut until the same shortcut is used again, the mode button is turned off or a finger is read.
    struct CustomProfile{
        bool enabled;               // false means the slot is unused
        char name[24];              // Own name. Empty uses the default name of the web interface
        Shortcut combo;             // The shortcut that starts the profile
        DriveMode gears[NUMDRIVEMODES];
    };
    CustomProfile customModes[NUMCUSTOMPROFILES];
    int8_t activeCustom = -1;       // Profile started by its shortcut, -1 none

    // Id of the running profile: 0-2 normal modes, 3-5 master modes, 6+ custom profiles, -1 none
    int8_t getActiveProfile();
    // Shortcut that toggles the master modes. Only used without fingerprint reader. Empty = off.
    Shortcut masterCombo;
    // Longest pause between two inputs of a shortcut
    uint16_t comboGapMs = 1500;
    // True if the shortcut does not clash with another one (equal, or the start or end of it).
    // skipSlot is a custom profile and skipMaster the master shortcut that are left out of the check.
    bool comboFree(const Shortcut& s, int8_t skipSlot, bool skipMaster, bool skipPolice = false);

    // Police mode: its shortcut switches the screen of the display on and limits every gear to POLICE_KMH with the
    // settings of the normal gears. The same shortcut ends it and brings the previous state back. Empty = off.
    static constexpr float POLICE_KMH = 20.0f;
    Shortcut policeCombo;
    bool policeActive = false;
    void togglePolice(VehicleControls::ControlState& controls);

    VehicleControls& controls;
    VescUart vesc;
    FingerprintReader* fingerprint = nullptr;
    mc_configuration mcconf; // VESC motor config

    float warnTempMot = 80;
    float warnTempMos = 80;

    uint8_t getMotorPoles();
    float getWheelDiam();

    // Live values for the web interface
    float getSpeedKmh(){ return curSpeedKmh; }
    float getPowerW(){ return powerW; }           // Battery power, negative while regenerating
    float getWhPerKm(){ return whPerKm; }         // Recent average consumption
    float getRemainingWh(){ return remainingWh; } // Energy left in the battery according to the BMS
    float getRangeKm(){ return remainingWh / whPerKm; }
    const VehicleControls::ControlState& getControlState(){ return curControlState; }

    // Odometer and trip counter. Both are stored in flash while the scooter stands still.
    float getOdoKm(){ return odoKm; }
    float getTripKm(){ return tripKm; }
    float getTripWh(){ return tripWh; }
    uint32_t getTripSeconds(){ return (uint32_t)tripMovingS; } // Time spent moving
    float getTripMaxKmh(){ return tripMaxKmh; }
    float getPeakW(){ return peakW; }             // Highest battery power since the last trip reset or start
    void resetTrip();
    void setDisplayOff(bool off);                 // Dark screen of the original display, stored at once
    void setOdoKm(float km);

    // A new odometer value from the web interface only counts after a shortcut on the scooter:
    // brake lever 3 times, then left indicator, within ODO_CONFIRM_MS.
    static constexpr uint32_t ODO_CONFIRM_MS = 30000;
    void requestOdoKm(float km);      // Waits for the confirmation
    void cancelOdoKm(){ odoPendingKm = -1; }
    float getOdoPendingKm(){ return odoPendingKm >= 0 && (int32_t)(millis() - odoPendingUntil) < 0 ? odoPendingKm : -1; }
    uint32_t getOdoPendingMs(){ return getOdoPendingKm() < 0 ? 0 : odoPendingUntil - millis(); }

protected:
    void task(void * pvParameters);
    LightState curLightState;
    VehicleControls::ControlState curControlState;
    VehicleControls::ControlState lastControlState;

    packBasicInfoStruct curBmsdata;

    bool directMode = true;
    // float maxCurrent = 10;
    uint8_t poles = 30;
    float wheelDiamMM = 250; // Make configurable. 225 or 250?
    float rpmToKmh = 0;

    const uint8_t vescValUpdInterval = 0; // 0 always update, 1, half rate...
    const uint8_t vescKeepaliveInterval = 100;
    uint8_t vescValUpdCnt = 0, vescKeepaliveCnt = 0;
    float curSpeedKmh = 0;

    bool zerostartWait = false;

    // Consumption and range estimate. Energy and distance are summed over a sliding window
    // of roughly consumptionWindowKm so the estimate follows the current riding style.
    void updateEnergy();
    static constexpr float consumptionWindowKm = 3.0f;
    static constexpr float minWhPerKm = 5.0f;
    float powerW = 0;
    float peakW = 0;
    float whPerKm = 20.0f;      // Start value until enough distance is driven
    float remainingWh = 0;
    float windowWh = 10.0f;
    float windowKm = 0.5f;
    uint32_t lastEnergyMs = 0;

    // Trip counter and odometer. Written to flash only while standing, at most once a minute.
    static constexpr float tripMinKmh = 0.5f;           // Slower than this counts as standing
    static constexpr uint32_t tripSaveIntervalMs = 60000;
    float odoKm = 0;
    float tripKm = 0;
    float tripWh = 0;
    float tripMovingS = 0;
    float tripMaxKmh = 0;
    bool tripDirty = false;
    uint32_t lastTripSaveMs = 0;
    void saveTrip();
    void saveTripIfIdle();

    // Throttle after ramp and curve of the running profile. The raw value is still used for braking and idle checks.
    float shapeThrottle(float raw);
    float thrRamped = 0;
    uint32_t lastShapeMs = 0;

    bool policeWasBlank = false; // Screen state before the police mode

    volatile float odoPendingKm = -1; // Odometer value that waits for its confirmation, -1 none
    uint32_t odoPendingUntil = 0;
    volatile bool odoArm = false;     // A new request: older inputs do not count for the confirmation
    Shortcut odoCombo;

    void updateAlarm();
    uint32_t alarmUntilMs = 0;
    bool alarmTest = false;

    // Field weakening per gear: a mode with fwOff limits the duty (temporary VESC setting, not stored in the VESC)
    // to just below the start of field weakening. Nothing is sent for modes that leave it on.
    void updateFieldWeakening();
    void sendTempDuty(float maxDuty);
    int8_t fwApplied = -1;        // -1 nothing sent since the VESC connected, 0 limited, 1 normal
    uint32_t fwLastSendMs = 0;

    // Cruise control state
    float cruiseSpeed = 0;        // Target speed, 0 = off
    float cruiseCurrent = 0;      // Integral part of the controller in A
    float cruiseRefThr = 0;       // Throttle position that is being held
    uint32_t cruiseHoldSince = 0; // Since when the throttle stays at cruiseRefThr, 0 = not holding
    uint32_t lastCruiseMs = 0;
    void cancelCruise(const char* reason);
    // Returns the cruise current while cruise control is on, or a negative number when it is off
    float updateCruise(float modeMaxSpeed, float modeMaxCurrent);

    LogEntry eventLog[LOG_SIZE];
    uint8_t logNext = 0;   // Slot of the next entry
    uint8_t logCount = 0;
    portMUX_TYPE logMux = portMUX_INITIALIZER_UNLOCKED;
    bool lastVescOk = false, lastBmsOk = false, lastDisplayOk = false, lastTempErr = false;
    int lastFault = 0;

    // Master mode gesture without fingerprint reader: 3 fast mode presses, then left indicator
    // Recent inputs for the shortcut detection. They are dropped after comboGapMs without a new input.
    struct Input{ uint8_t type; uint8_t arg; };
    static constexpr uint8_t INPUT_HISTORY = 16;
    Input inputs[INPUT_HISTORY];
    uint8_t inputCount = 0;
    uint32_t lastInputMs = 0;

    const float speedLimBegin = 0.80;
    const float speedLimEnd = 0.95;

    // Warn if the temp limit is exceeded by this margin between the start and end limits.
    // Example: 80°C Start, 100°C end, 0.25 factor = (100-80) * 0.25 + 80 = 85°C Warning
    const float tempWarnFactor = 0.25; 
};


#endif
