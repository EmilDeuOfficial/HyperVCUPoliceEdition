#include "vcu/vcu.h"
#include <ArduinoNvs.h>
#include <stdarg.h>
#include <esp_system.h>

TaskHandle_t* VCU::taskHandle;
VCU* VCU::instance = 0;

TaskHandle_t* VehicleControls::taskHandle;
VehicleControls* VehicleControls::instance = 0;

const String nvsKeys_Modes[VCU::NUMDRIVESUBMODES][VCU::NUMDRIVEMODES][3] = {
    {{"M1CUR","M1SPD","M1MOD"},{"M2CUR","M2SPD","M2MOD"},{"M3CUR","M3SPD","M3MOD"}},
    {{"M1BCUR","M1BSPD","M1BMOD"},{"M2BCUR","M2BSPD","M2BMOD"},{"M3BCUR","M3BSPD","M3BMOD"}}
};

// NVS key of the name of a built in mode, for example NM01 for master mode 2
static String nameKey(uint8_t set, uint8_t idx){
    return "NM" + String(set) + String(idx);
}

// NVS keys of the throttle curve (TC) and ramp (TR) of a built in mode
static String curveKey(uint8_t set, uint8_t idx){
    return "TC" + String(set) + String(idx);
}
static String rampKey(uint8_t set, uint8_t idx){
    return "TR" + String(set) + String(idx);
}

const String nvsKey_P = "PID_P";
const String nvsKey_I = "PID_I";
const String nvsKey_D = "PID_D";
const String nvsKey_brakecurrent = "BRK_A";
const String nvsKey_offthcurrent = "OFT_BRK_A";
const String nvsKey_brakeRamp = "BRK_RMP";
// const String nvsKey_wheelDiam = "WHL_MM";
// const String nvsKey_motorpoles= "MT_PLS";

VCU::VCU(VehicleControls& controls,FingerprintReader* fingerprint)
: controls(controls),fingerprint(fingerprint),vesc(25)
{
    instance = this;
    for(uint8_t i = 0;i<NUMDRIVEMODES;i++){
        stockModes[i] = driveModes[0][i];
    }
    memset(&masterCombo, 0, sizeof(masterCombo));
    masterCombo.len = 2;
    masterCombo.type[0] = STEP_MODE_ANY; masterCombo.count[0] = 3;
    masterCombo.type[1] = STEP_LEFT;     masterCombo.count[1] = 1;
    memset(customModes, 0, sizeof(customModes));
    for(uint8_t n = 0;n<NUMCUSTOMPROFILES;n++){
        customModes[n].maxCurrent = 20;
        customModes[n].maxSpeed = 15;
    }
    if(fingerprint){
        fingerprint->registerCallback([](int finger){instance->fpCb(finger);});
    }
    // loadSettings();
}

void VCU::saveSettings(){
    for(uint8_t m = 0;m< NUMDRIVESUBMODES;m++){
        for(uint8_t i = 0;i<NUMDRIVEMODES;i++){
            NVS.setFloat(nvsKeys_Modes[m][i][0],driveModes[m][i].maxCurrent,false);
            NVS.setFloat(nvsKeys_Modes[m][i][1],driveModes[m][i].maxSpeed,false);
            uint16_t modeSetting = driveModes[m][i].currentMode ? 1 : 0;
            modeSetting |= driveModes[m][i].zeroStart ? 0b10 : 0;
            NVS.setInt(nvsKeys_Modes[m][i][2],modeSetting,false);
        }
    }
    // Names of the built in modes and all custom profiles
    for(uint8_t m = 0;m< NUMDRIVESUBMODES;m++){
        for(uint8_t i = 0;i<NUMDRIVEMODES;i++){
            NVS.setString(nameKey(m,i),String(driveModes[m][i].name),false);
            NVS.setFloat(curveKey(m,i),driveModes[m][i].throttleCurve,false);
            NVS.setFloat(rampKey(m,i),driveModes[m][i].throttleRamp,false);
        }
    }
    for(uint8_t n = 0;n<NUMCUSTOMPROFILES;n++){
        String k = "CU" + String(n);
        const DriveMode& p = customModes[n];
        NVS.setInt(k + "EN",p.enabled ? 1 : 0,false);
        NVS.setFloat(k + "CUR",p.maxCurrent,false);
        NVS.setFloat(k + "SPD",p.maxSpeed,false);
        NVS.setInt(k + "MOD",(p.currentMode ? 1 : 0) | (p.zeroStart ? 0b10 : 0),false);
        NVS.setString(k + "NAM",String(p.name),false);
        NVS.setString(k + "CMB",shortcutToString(p.combo),false);
        NVS.setFloat(k + "CRV",p.throttleCurve,false);
        NVS.setFloat(k + "RMP",p.throttleRamp,false);
    }
    NVS.setInt("ALEN",alarmEnabled ? 1 : 0,false);
    NVS.setFloat("ALSPD",alarmSpeedKmh,false);
    NVS.setInt("ALDUR",alarmSeconds,false);
    NVS.setString("MCMB",shortcutToString(masterCombo),false);
    NVS.setInt("CGAP",comboGapMs,false);
    NVS.setFloat(nvsKey_P,speedP,false);
    NVS.setFloat(nvsKey_I,speedI,false);
    NVS.setFloat(nvsKey_D,speedD,false);
    NVS.setFloat(nvsKey_offthcurrent,offThrottleBrake,false);
    NVS.setFloat(nvsKey_brakecurrent,brakeCurrent,false);
    NVS.setFloat(nvsKey_brakeRamp,brakeRamp,false);
    // NVS.setFloat(nvsKey_wheelDiam,wheelDiamMM,false);
    // NVS.setInt(nvsKey_motorpoles,poles,false);
    NVS.commit();
}

void VCU::loadSettings(){
    for(uint8_t m = 0;m< NUMDRIVESUBMODES;m++){
        for(uint8_t i = 0;i<NUMDRIVEMODES;i++){
            driveModes[m][i].maxCurrent = NVS.getFloat(nvsKeys_Modes[m][i][0],driveModes[m][i].maxCurrent);
            driveModes[m][i].maxSpeed = NVS.getFloat(nvsKeys_Modes[m][i][1],driveModes[m][i].maxSpeed);
            int16_t modeSetting = NVS.getInt(nvsKeys_Modes[m][i][2],-1);
            if(modeSetting != -1){
                driveModes[m][i].currentMode = (modeSetting & 0b1) != 0;
                driveModes[m][i].zeroStart = (modeSetting & 0b10) != 0;
            }            
        }
    }
    for(uint8_t m = 0;m< NUMDRIVESUBMODES;m++){
        for(uint8_t i = 0;i<NUMDRIVEMODES;i++){
            setProfileName(driveModes[m][i].name,NVS.getString(nameKey(m,i),"").c_str());
            driveModes[m][i].throttleCurve = constrain(NVS.getFloat(curveKey(m,i),0.0f),-1.0f,1.0f);
            driveModes[m][i].throttleRamp = constrain(NVS.getFloat(rampKey(m,i),0.0f),0.0f,5.0f);
        }
    }
    for(uint8_t n = 0;n<NUMCUSTOMPROFILES;n++){
        String k = "CU" + String(n);
        DriveMode& p = customModes[n];
        p.enabled = NVS.getInt(k + "EN",0) != 0;
        p.maxCurrent = NVS.getFloat(k + "CUR",p.maxCurrent);
        p.maxSpeed = NVS.getFloat(k + "SPD",p.maxSpeed);
        int16_t modeSetting = NVS.getInt(k + "MOD",0);
        p.currentMode = (modeSetting & 0b1) != 0;
        p.zeroStart = (modeSetting & 0b10) != 0;
        setProfileName(p.name,NVS.getString(k + "NAM","").c_str());
        if(!parseShortcut(NVS.getString(k + "CMB","").c_str(),p.combo)){
            memset(&p.combo,0,sizeof(p.combo));
        }
        p.throttleCurve = constrain(NVS.getFloat(k + "CRV",0.0f),-1.0f,1.0f);
        p.throttleRamp = constrain(NVS.getFloat(k + "RMP",0.0f),0.0f,5.0f);
    }
    alarmEnabled = NVS.getInt("ALEN",1) != 0;
    alarmSpeedKmh = constrain(NVS.getFloat("ALSPD",alarmSpeedKmh),0.3f,10.0f);
    alarmSeconds = constrain((int)NVS.getInt("ALDUR",alarmSeconds),5,300);
    if(NVS.getString("MCMB","-") != "-"){ // Keep the default when nothing was saved. An empty text means the shortcut was turned off.
        if(!parseShortcut(NVS.getString("MCMB","").c_str(),masterCombo)){
            memset(&masterCombo,0,sizeof(masterCombo));
        }
    }
    int32_t gap = NVS.getInt("CGAP",comboGapMs);
    comboGapMs = constrain(gap,300,3000);
    speedP = NVS.getFloat(nvsKey_P,speedP);
    speedI = NVS.getFloat(nvsKey_I,speedI);
    speedD = NVS.getFloat(nvsKey_D,speedD);
    offThrottleBrake = NVS.getFloat(nvsKey_offthcurrent,offThrottleBrake);
    brakeCurrent = NVS.getFloat(nvsKey_brakecurrent,brakeCurrent);
    brakeRamp = NVS.getFloat(nvsKey_brakeRamp,brakeRamp);
    // wheelDiamMM = NVS.getFloat(nvsKey_wheelDiam,wheelDiamMM);
    // poles = NVS.getInt(nvsKey_motorpoles,poles);

    odoKm = max(0.0f, NVS.getFloat("ODO",0.0f));
    tripKm = max(0.0f, NVS.getFloat("TRKM",0.0f));
    tripWh = max(0.0f, NVS.getFloat("TRWH",0.0f));
    tripMovingS = max(0, (int)NVS.getInt("TRSEC",0));
    tripMaxKmh = max(0.0f, NVS.getFloat("TRMAX",0.0f));

    rpmToKmh = updateSpeedScale(wheelDiamMM,poles);
}

// The odometer and the trip are not part of "Save to flash": they are stored on their own while the scooter stands.
void VCU::saveTrip(){
    NVS.setFloat("ODO",odoKm,false);
    NVS.setFloat("TRKM",tripKm,false);
    NVS.setFloat("TRWH",tripWh,false);
    NVS.setInt("TRSEC",(int32_t)tripMovingS,false);
    NVS.setFloat("TRMAX",tripMaxKmh,false);
    NVS.commit();
    tripDirty = false;
    lastTripSaveMs = millis();
}

void VCU::saveTripIfIdle(){
    if(tripDirty && curSpeedKmh < tripMinKmh && millis() - lastTripSaveMs > tripSaveIntervalMs){
        saveTrip();
    }
}

void VCU::resetTrip(){
    tripKm = 0;
    tripWh = 0;
    tripMovingS = 0;
    tripMaxKmh = 0;
    saveTrip();
}

void VCU::setOdoKm(float km){
    odoKm = constrain(km,0.0f,999999.0f);
    saveTrip();
}

// ---------- Event log ----------

void VCU::logEvent(const char* format, ...){
    LogEntry e;
    e.sec = millis() / 1000;
    va_list args;
    va_start(args,format);
    vsnprintf(e.text,sizeof(e.text),format,args);
    va_end(args);
    portENTER_CRITICAL(&logMux);
    eventLog[logNext] = e;
    logNext = (logNext + 1) % LOG_SIZE;
    if(logCount < LOG_SIZE) logCount++;
    portEXIT_CRITICAL(&logMux);
}

uint8_t VCU::copyLog(LogEntry* out, uint8_t max){
    portENTER_CRITICAL(&logMux);
    uint8_t n = min(logCount,max);
    uint8_t first = (logNext + LOG_SIZE - n) % LOG_SIZE;
    for(uint8_t i = 0;i<n;i++){
        out[i] = eventLog[(first + i) % LOG_SIZE];
    }
    portEXIT_CRITICAL(&logMux);
    return n;
}

// ---------- Theft alarm ----------

void VCU::startAlarmTest(){
    alarmTest = true;
    alarmActive = true;
    alarmUntilMs = millis() + 5000;
    logEvent("Alarm test");
}

void VCU::updateAlarm(){
    uint32_t now = millis();
    bool moved = locked && alarmEnabled && curSpeedKmh >= alarmSpeedKmh;
    if(moved){
        if(!alarmActive){
            alarmCount++;
            logEvent("Alarm: moved at %.1f km/h",curSpeedKmh);
        }
        alarmTest = false;
        alarmActive = true;
        alarmUntilMs = now + (uint32_t)alarmSeconds * 1000;
    }else if(alarmActive && (int32_t)(now - alarmUntilMs) >= 0){
        alarmActive = false;
        alarmTest = false;
    }else if(alarmActive && !alarmTest && (!locked || !alarmEnabled)){
        alarmActive = false; // Unlocked or switched off
    }
}

// ---------- Throttle shaping ----------

float VCU::shapeThrottle(float raw){
    uint32_t now = millis();
    float dt = lastShapeMs ? min(0.1f,(now - lastShapeMs) / 1000.0f) : 0.0f;
    lastShapeMs = now;
    float t = raw;
    if(curDriveMode && curDriveMode->throttleRamp > 0.0f){
        // Rises at most 1/ramp per second. Releasing the throttle takes effect at once.
        thrRamped = (raw > thrRamped) ? min(raw,thrRamped + dt / curDriveMode->throttleRamp) : raw;
        t = thrRamped;
    }else{
        thrRamped = raw;
    }
    if(curDriveMode && curDriveMode->throttleCurve != 0.0f && t > 0.0f){
        t = powf(t,powf(2.0f,curDriveMode->throttleCurve)); // 0: linear, +1: t squared, -1: square root
    }
    return constrain(t,0.0f,1.0f);
}

void VCU::task(void * pvParameters){
    // loadSettings();
    logEvent("Start (%s)",resetReasonText());
    controls.setup();
    controls.run();

    VESC_SERIAL.begin(115200);
    vesc.setSerialPort(&VESC_SERIAL);
    if(VESC_EN_MODE == OUTPUT){
        digitalWrite(VESC_EN,1); // Enable VESC power so vescOn reads true and the loop can (re)run setupVesc()
    }
    vescOk = false;
    lastVescRetry = millis() + 1500; // Delay init

    while(fingerprint && !fingerprint->getReady()){
        delay(50);
    }
    setLocked(fingerprint && fingerprint->getConnected()); // Only set locked if fingerprint reader available. Should probably have a UI setting....
    rpmToKmh = updateSpeedScale(wheelDiamMM,poles);

    running = true;

    // Maybe run vesc/speed control and display in different tasks?
    while(running){
        vTaskDelay(interval);

        VehicleControls::ControlState newControls = controls.getControls();
        bool vescOn = (VESC_EN_MODE == OUTPUT) ? digitalRead(VESC_EN) : true;
        if(vescOn){

            if(!vescOk && (millis() - lastVescRetry > 500)){
                // Retry, non-blocking so lights/display keep updating
                lastVescRetry = millis();
                vescOk = setupVesc();
            }
            
            if(vescValUpdCnt++ > vescValUpdInterval){
                if(newControls.connected && (vescKeepaliveCnt++ > vescKeepaliveInterval)){
                    vesc.sendKeepalive();
                    vescKeepaliveCnt = 0;
                }
                vescValUpdCnt = 0;
                vescOk &= vesc.getVescValues(); // Update values
                lastSpeed = curSpeedKmh;
                curSpeedKmh = abs(vesc.data.rpm * rpmToKmh); // Absolute speed
                if(vescOk) updateEnergy();
            }

        }else{
            if(vescOk){
                vescOk = false;
                Serial.println("Vesc disconnected");
            }
        }
        saveTripIfIdle();

        // Control changes
        if(newControls.indicators != curControlState.indicators && curControlState.indicators == 0){
            curLightState.indicatorCounter = 0; // Reset indicator counter
        }else{
            curLightState.indicatorCounter += 1;
        }

        if(newControls.mode != curControlState.mode){
            if(newControls.mode == 0){ // Reset temporary modes when switching to 0
                masterMode = false;
                zerostart = false;
            }
            updateDriveMode(newControls,masterMode ? 1 : 0);

        }

        // Inputs for the shortcuts. The order of the checks is the order they are recorded when several happen at once.
        if(newControls.connected){
            if(newControls.mode != curControlState.mode) pushInput(STEP_MODE_ANY, newControls.mode, newControls);
            if((newControls.indicators & 0x01) && !(curControlState.indicators & 0x01)) pushInput(STEP_LEFT, 0, newControls);
            if((newControls.indicators & 0x02) && !(curControlState.indicators & 0x02)) pushInput(STEP_RIGHT, 0, newControls);
            if(newControls.light != curControlState.light) pushInput(STEP_LIGHT, 0, newControls);
            if(newControls.brake && !curControlState.brake) pushInput(STEP_BRAKE, 0, newControls);
            if(newControls.specialmode && !curControlState.specialmode) pushInput(STEP_WALK, 0, newControls);
            if(curControlState.throttleRaw < 0.5f && newControls.throttleRaw >= 0.9f) pushInput(STEP_THROTTLE, 0, newControls);
        }

        if(newControls.brake && curSpeedKmh < minspeed){
            // Quick Full throttle pull while standing and holding brake
            if(curControlState.throttleRaw < 0.9 && newControls.throttleRaw == 1.0){
                zerostartWait = true;
            }else if(curControlState.throttleRaw > 0.1 && newControls.throttleRaw == 0 && zerostartWait){
                zerostartWait = false;
                zerostart = !zerostart;
            }
        }
        // Apply new controls
        lastControlState = curControlState;
        curControlState = newControls;
        

        curBmsdata = controls.getBMS()->getBmsBasicData();
        remainingWh = curBmsdata.CapacityRemainWh / 10.0f; // BMS reports 0.1Wh

        updateAlarm();
        updateLights();
        updateDisplayState();

        // Errstates:
        controls.currentDisplay.errors = 0;
        if(vescOk){
            updateMotor();
            // controls.currentDisplay.errors &= ~VCUERR_VESCNOK;
        }else{
            controls.currentDisplay.errors |= VCUERR_VESCNOK;
        }
        if(vesc.data.tempMosfet > warnTempMos || vesc.data.tempMotor > warnTempMot){
            controls.currentDisplay.errors |= VCUERR_VESCTEMP;
        }
        if(locked){
            controls.currentDisplay.errors |= VCUERR_LOCKED;
        }

        // Events for the diagnosis page: only changes are logged
        if(vescOk != lastVescOk){
            lastVescOk = vescOk;
            if(vescOk) logEvent("VESC connected (FW %d.%d)",vesc.fw_version.major,vesc.fw_version.minor);
            else logEvent("VESC connection lost");
        }
        int fault = vescOk ? (int)vesc.data.error : 0;
        if(fault != lastFault){
            lastFault = fault;
            if(fault) logEvent("VESC fault code %d",fault);
            else logEvent("VESC fault cleared");
        }
        bool bmsNow = controls.getBMS() && controls.getBMS()->getBmsConnected();
        if(bmsNow != lastBmsOk){
            lastBmsOk = bmsNow;
            logEvent(bmsNow ? "BMS connected" : "BMS connection lost");
        }
        if(newControls.connected != lastDisplayOk){
            lastDisplayOk = newControls.connected;
            logEvent(newControls.connected ? "Display connected" : "Display connection lost");
        }
        bool tempErr = (controls.currentDisplay.errors & VCUERR_VESCTEMP) != 0;
        if(tempErr != lastTempErr){
            lastTempErr = tempErr;
            if(tempErr) logEvent("Temperature warning (motor %.0f, FET %.0f C)",vesc.data.tempMotor,vesc.data.tempMosfet);
            else logEvent("Temperature back to normal");
        }
    }
}

const char* VCU::resetReasonText(){
    switch(esp_reset_reason()){
        case ESP_RST_POWERON: return "power on";
        case ESP_RST_SW: return "software restart";
        case ESP_RST_PANIC: return "crash";
        case ESP_RST_INT_WDT:
        case ESP_RST_TASK_WDT:
        case ESP_RST_WDT: return "watchdog";
        case ESP_RST_BROWNOUT: return "brownout";
        case ESP_RST_DEEPSLEEP: return "deep sleep";
        default: return "other";
    }
}

void VCU::updateEnergy(){
    uint32_t now = millis();
    float dt = (now - lastEnergyMs) / 1000.0f;
    lastEnergyMs = now;
    if(dt <= 0 || dt > 1.0f){
        return; // First call or long gap
    }
    float v = vesc.data.inpVoltage, a = vesc.data.avgInputCurrent;
    powerW = (isfinite(v) && isfinite(a)) ? v * a : 0;

    float dKm = curSpeedKmh * dt / 3600.0f;

    // Odometer and trip. Net energy: regeneration reduces the used energy.
    tripWh = max(0.0f, tripWh + powerW * dt / 3600.0f);
    if(curSpeedKmh >= tripMinKmh){
        odoKm += dKm;
        tripKm += dKm;
        tripMovingS += dt;
        tripMaxKmh = max(tripMaxKmh, curSpeedKmh);
        tripDirty = true;
    }

    if(dKm > 0){
        float keep = 1.0f - min(1.0f, dKm / consumptionWindowKm);
        windowWh = windowWh * keep + powerW * dt / 3600.0f;
        windowKm = windowKm * keep + dKm;
    }
    if(windowKm > 0.05f){
        whPerKm = max(minWhPerKm, windowWh / windowKm);
    }
}

void VCU::setProfileName(char* dst, const char* src){
    size_t n = 0;
    const uint8_t* p = (const uint8_t*)src;
    while(*p && n < 23){
        size_t len = (*p < 0x80) ? 1 : ((*p >> 5) == 0x6) ? 2 : ((*p >> 4) == 0xE) ? 3 : ((*p >> 3) == 0x1E) ? 4 : 0;
        if(len == 0 || n + len > 23) break; // Invalid byte or would not fit completely
        bool ok = true;
        for(size_t k = 1; k < len; k++){
            if((p[k] & 0xC0) != 0x80){ ok = false; break; } // Truncated sequence
        }
        if(!ok) break;
        if(len == 1 && *p < 0x20){ p++; continue; } // Control character
        memcpy(dst + n, p, len);
        n += len;
        p += len;
    }
    dst[n] = 0;
}

int8_t VCU::getActiveProfile(){
    for(uint8_t m = 0;m<NUMDRIVESUBMODES;m++){
        for(uint8_t i = 0;i<NUMDRIVEMODES;i++){
            if(curDriveMode == &driveModes[m][i]) return m*NUMDRIVEMODES + i;
        }
    }
    for(uint8_t n = 0;n<NUMCUSTOMPROFILES;n++){
        if(curDriveMode == &customModes[n]) return NUMDRIVESUBMODES*NUMDRIVEMODES + n;
    }
    return -1;
}

// Expands a shortcut into the list of its single inputs
static uint8_t flattenShortcut(const VCU::Shortcut& s, uint8_t* out){
    uint8_t n = 0;
    for(uint8_t i = 0;i<s.len && i<VCU::SHORTCUT_MAX_STEPS;i++){
        for(uint8_t k = 0;k<s.count[i] && n<VCU::COMBO_MAX_INPUTS;k++){
            out[n++] = s.type[i];
        }
    }
    return n;
}

static bool stepsOverlap(uint8_t a, uint8_t b){
    if(a == b) return true;
    // "Any mode change" also happens when switching to a specific mode
    bool aMode = a >= VCU::STEP_MODE_1 && a <= VCU::STEP_MODE_3;
    bool bMode = b >= VCU::STEP_MODE_1 && b <= VCU::STEP_MODE_3;
    return (a == VCU::STEP_MODE_ANY && bMode) || (b == VCU::STEP_MODE_ANY && aMode);
}

// Two shortcuts clash when one of them is equal to, or the start or the end of the other
static bool shortcutsClash(const VCU::Shortcut& x, const VCU::Shortcut& y){
    uint8_t a[VCU::COMBO_MAX_INPUTS], b[VCU::COMBO_MAX_INPUTS];
    uint8_t na = flattenShortcut(x, a), nb = flattenShortcut(y, b);
    if(na == 0 || nb == 0) return false;
    const uint8_t* shortList = na <= nb ? a : b;
    const uint8_t* longList = na <= nb ? b : a;
    uint8_t ns = na <= nb ? na : nb, nl = na <= nb ? nb : na;
    bool prefix = true, suffix = true;
    for(uint8_t i = 0;i<ns;i++){
        if(!stepsOverlap(shortList[i], longList[i])) prefix = false;
        if(!stepsOverlap(shortList[i], longList[nl - ns + i])) suffix = false;
    }
    return prefix || suffix;
}

bool VCU::comboFree(const Shortcut& s, int8_t skipSlot, bool skipMaster){
    if(s.len == 0) return true;
    if(!skipMaster && shortcutsClash(s, masterCombo)) return false;
    for(uint8_t n = 0;n<NUMCUSTOMPROFILES;n++){
        if((int8_t)n == skipSlot || !customModes[n].enabled) continue;
        if(shortcutsClash(s, customModes[n].combo)) return false;
    }
    return true;
}

bool VCU::parseShortcut(const char* text, Shortcut& out){
    memset(&out, 0, sizeof(out));
    if(!text || !*text) return true; // No shortcut
    const char* p = text;
    uint8_t total = 0;
    while(*p){
        int type = 0, count = 0, used = 0;
        if(sscanf(p, "%d:%d%n", &type, &count, &used) != 2) break;
        if(type < 1 || type > STEP_LAST || count < 1 || count > 9 || out.len >= SHORTCUT_MAX_STEPS) break;
        total += count;
        out.type[out.len] = type;
        out.count[out.len] = count;
        out.len++;
        p += used;
        if(*p == ',') p++;
        else if(*p) break;
        if(!*p && p[-1] != ',') {
            if(total >= COMBO_MIN_INPUTS && total <= COMBO_MAX_INPUTS) return true;
            break;
        }
    }
    memset(&out, 0, sizeof(out));
    return false;
}

String VCU::shortcutToString(const Shortcut& s){
    String r;
    for(uint8_t i = 0;i<s.len && i<SHORTCUT_MAX_STEPS;i++){
        if(i) r += ',';
        r += String(s.type[i]) + ":" + String(s.count[i]);
    }
    return r;
}

// True if the last inputs are exactly the inputs of the shortcut
bool VCU::shortcutMatches(const Shortcut& s){
    uint8_t total = 0;
    for(uint8_t i = 0;i<s.len;i++) total += s.count[i];
    if(s.len == 0 || total < COMBO_MIN_INPUTS || total > inputCount) return false;
    uint8_t pos = inputCount - total;
    for(uint8_t i = 0;i<s.len;i++){
        for(uint8_t k = 0;k<s.count[i];k++, pos++){
            uint8_t step = s.type[i];
            const Input& in = inputs[pos];
            bool ok;
            if(step == STEP_MODE_ANY) ok = in.type == STEP_MODE_ANY;
            else if(step >= STEP_MODE_1 && step <= STEP_MODE_3) ok = in.type == STEP_MODE_ANY && in.arg == step - STEP_MODE_1 + 1;
            else ok = in.type == step;
            if(!ok) return false;
        }
    }
    return true;
}

void VCU::pushInput(uint8_t type, uint8_t arg, VehicleControls::ControlState& controls){
    uint32_t now = millis();
    if(inputCount && now - lastInputMs > comboGapMs){
        inputCount = 0; // Too long a pause: a new shortcut starts
    }
    lastInputMs = now;
    if(inputCount == INPUT_HISTORY){
        memmove(inputs, inputs + 1, (INPUT_HISTORY - 1) * sizeof(Input));
        inputCount--;
    }
    inputs[inputCount].type = type;
    inputs[inputCount].arg = arg;
    inputCount++;

    bool noFingerprint = !fingerprint || !fingerprint->getConnected();
    if(noFingerprint && shortcutMatches(masterCombo)){
        inputCount = 0;
        fpCb(1); // Force master finger
        return;
    }
    for(uint8_t n = 0;n<NUMCUSTOMPROFILES;n++){
        if(customModes[n].enabled && shortcutMatches(customModes[n].combo)){
            inputCount = 0;
            activateCustom(n, controls, noFingerprint);
            return;
        }
    }
}

void VCU::activateCustom(uint8_t slot, VehicleControls::ControlState& controls, bool noFingerprint){
    if(controls.mode == 0 || locked) return;
    if(!noFingerprint && !masterMode) return; // With a fingerprint reader only master fingers may use shortcuts
    DriveMode& p = customModes[slot];
    if(curDriveMode == &p){
        updateDriveMode(controls,masterMode ? 1 : 0); // Same shortcut again: back to the normal mode
    }else{
        changeDriveMode(&p);
    }
}

void VCU::updateDriveMode(VehicleControls::ControlState& newControls,uint8_t submode){
    if(newControls.mode == 0){
        return; // Should never be possible
    }
    changeDriveMode(&driveModes[submode][newControls.mode-1]);
}


void VCU::changeDriveMode(DriveMode* mode){
    curDriveMode = mode;
    // Reset PID, setup limits
    speedPv = 0; speedIv = 0; speedDv = 0;

}

void VCU::fpCb(int finger){
    if(finger < 0){
        // Invalid finger
        // Serial.println("Invalid finger");
        masterMode = false;
        updateDriveMode(curControlState,0);
        return;
    }else if(finger < 10){
        // Master finger
        Serial.println("Master finger");
        if(curControlState.mode != 0 && !locked){ // Do not enter master mode immediately
            masterMode = !masterMode;
        }
    }else{
        // Valid finger
        Serial.println("Valid finger");
        masterMode = false;
    }
    updateDriveMode(curControlState,masterMode ? 1 : 0);
    // Serial.println(finger);
    setLocked(false);
}

void VCU::setLocked(bool locked){
    
    if(this->locked == locked){
        return;
    }
    if(locked){
        // Brake vesc
        vesc.setBrakeCurrent(lockCurrent);
        digitalWrite(VESC_KILL,LOW); // Disable vesc
    }else{
        vesc.setBrakeCurrent(0);
        digitalWrite(VESC_KILL,HIGH); // Unlock vesc
    }
    this->locked = locked;
    logEvent(locked ? "Locked" : "Unlocked");
}

bool VCU::setupVesc(){
    
    // vesc.setDebugPort(&Serial);
    vesc.setCurrent(0);
    if(VESC_EN_MODE == OUTPUT){
        digitalWrite(VESC_EN,1);
    }
    //vesc.setDebugPort(&DBG_SERIAL);

    // Log VESC FW version, needed to match COMM_GET_MCCONF/APPCONF wire format
    bool gotFw = vesc.getFWversion();
    if(gotFw){
        Serial.print("VESC FW: ");
        Serial.print(vesc.fw_version.major);
        Serial.print(".");
        Serial.println(vesc.fw_version.minor);
    }else{
        Serial.println("VESC FW version read failed");
        return false;
    }

    vTaskDelay(100);
    // Requires VESC FW6.05+ (see VescUart::deserializeMcConf/AppConf)
    bool gotMcConf = vesc.getMcConfig(mcconf);
    Serial.println(gotMcConf ? "VESC mcconf read ok" : "VESC mcconf read failed");

    if(gotMcConf){
        // Get relevant parameters directly from vesc
        Serial.println(mcconf.si_wheel_diameter * 1000);
        Serial.println(mcconf.l_temp_motor_start);
        if(mcconf.l_temp_motor_start > 0)   warnTempMot = mcconf.l_temp_motor_start + ((mcconf.l_temp_motor_end - mcconf.l_temp_motor_start) * 0.25);
        if(mcconf.l_temp_fet_start > 0)     warnTempMos = mcconf.l_temp_fet_start + ((mcconf.l_temp_fet_end - mcconf.l_temp_fet_start) * 0.25);
        if(mcconf.si_wheel_diameter > 0)    wheelDiamMM = mcconf.si_wheel_diameter * 1000;
        if(mcconf.si_motor_poles > 0)       poles = mcconf.si_motor_poles;
        
    }
    rpmToKmh = updateSpeedScale(wheelDiamMM,poles);
    return gotFw && gotMcConf;
}

float VCU::updateSpeedScale(float wheelDiamMM,int poles){
    this->wheelDiamMM = wheelDiamMM;
    this->poles = poles;
    this->rpmToKmh = ((wheelDiamMM/10)*0.001885f) / (poles / 2);
    return this->rpmToKmh;
}

void VCU::updateMotor(){
    if(locked){
        thrRamped = 0;
        vesc.setBrakeCurrent(lockCurrent);
        return;
    }
    if(!curControlState.connected || curControlState.mode == 0 || curDriveMode == nullptr || ((!zerostart && !curDriveMode->zeroStart) && (curSpeedKmh < minspeed))){
        thrRamped = 0;
        vesc.setCurrent(0);
        return;
    }
    float current = 0;
    if(curControlState.brake){
        thrRamped = 0; // Start the ramp again after braking
        updateBrakeCurrent(brakeCurrent); // Brake
        return;
    }else if(lastControlState.brake && !curControlState.brake){
        updateBrakeCurrent(0); // Do not brake
    }
    float thr = shapeThrottle(curControlState.throttle); // Ramp and curve of the running profile
    // Drive
    if(curDriveMode->currentMode){
        // Current control mode
        current = curDriveMode->maxCurrent * thr;
        static float speedLimCurrent; // Store last limited current
        if(curSpeedKmh >= curDriveMode->maxSpeed*speedLimBegin){
            double lastSpeedPv = speedPv;
            speedPv = curDriveMode->maxSpeed-curSpeedKmh;
            speedDv = speedPv-lastSpeedPv;
            if(speedLimCurrent < current || speedPv < 0){ // Only update I if less than demanded current
                speedIv += speedPv;
            }
            speedIv = max(speedIlimneg,min(speedIlim,speedIv)); // Limit
            speedLimCurrent = (speedPv * speedP + speedIv * speedI + speedDv * speedD)*speedPIDscale;
            float fadeT = min<float>(1.0f, (curSpeedKmh - curDriveMode->maxSpeed*speedLimBegin) / (curDriveMode->maxSpeed*(speedLimEnd-speedLimBegin)));
            float fadedCurrent = current*(1.0f-fadeT) + speedLimCurrent*fadeT;
            current = min<float>(current, fadedCurrent);
        }

        // vesc.setCurrent(current);

    }else{
        // Speed control mode. Target speed set by throttle
        float targetSpeed = thr * curDriveMode->maxSpeed;
        double lastSpeedPv = speedPv;
        speedPv = targetSpeed-curSpeedKmh;
        // speedDv = speedPv-lastSpeedPv; // Derivative of error
        speedDv = lastSpeed-curSpeedKmh; // Alternative based on speed possibly more effective
        speedIv += speedPv;
        speedIv = max(speedIlimneg,min(speedIlim,speedIv)); // Limit

        current = (speedPv * speedP + speedIv * speedI + speedDv * speedD)*speedPIDscale;
        
        if(curSpeedKmh > curDriveMode->maxSpeed){
            // current -= (curSpeedKmh-curDriveMode->maxSpeed) * 2;
            // if(speedIv > 0){
            //     speedIv = speedIv / 2; // Fast decay
            // }
        }
    }

    float minLim = minCurrent;
    if(curControlState.throttle < 0.1){
        minLim = 0;
        speedIv = 0;
        speedDv = 0;
    }        
  
    current = max(minLim,min(current,curDriveMode->maxCurrent));
    
    // Not braking. drive
    if(curControlState.throttle == 0.0f && offThrottleBrake && curSpeedKmh > minspeed && curControlState.mode != 0){
        updateBrakeCurrent(offThrottleBrake);
    }else{
        updateCurrent(current);
    }
        
    
    lastCurrent = current;
    
}

void VCU::updateBrakeCurrent(float targetCurrent){
    float lastBrake = curBrakeA;
    if(targetCurrent == 0){
        curBrakeA = 0;
    }else{
        if(brakeRamp > 0){
            curBrakeA = min(targetCurrent,curBrakeA + (brakeRamp*((float)interval/1000.0f)));
        }else{
            curBrakeA = targetCurrent;
        }
    }
    
    vesc.setBrakeCurrent(curBrakeA);
}

void VCU::updateCurrent(float current){
    if(curBrakeA){
        updateBrakeCurrent(0);
    }
    float lastCurrent = curCurrent;
    curCurrent = current;
    // if(abs(current) > abs(lastCurrent)){
    //     curCurrent = (current + (lastCurrent * currentSmoothing)) / (currentSmoothing+1);
    // }else{
    //     curCurrent = current;
    // }
    vesc.setCurrent(curCurrent);
}

void VCU::updateDisplayState(){
    
    controls.currentDisplay.batterypct = curBmsdata.CapacityRemainPercent;
    controls.currentDisplay.light = curLightState.front;
    controls.currentDisplay.speedkmh = curSpeedKmh; // get from vesc
    controls.currentDisplay.indicators = (curLightState.indl & 0x1) | ((curLightState.indr & 0x1) << 1);
    controls.currentDisplay.bt_n = round(vesc.data.tempMotor); // Show motor temperature in cycle counter
    //controls.currentDisplay.bt_n = curBmsdata.Cycles;

    if(!curDriveMode) return;
    controls.currentDisplay.warning = masterMode || ((zerostart || curDriveMode->zeroStart) && (curSpeedKmh < minspeed));
}

void VCU::updateLights(){
    // Do effects
    if(!curLightState.overrideLights){
        curLightState.brake = curControlState.brake;
        curLightState.front = curControlState.light & 0x01;
        curLightState.rear = curControlState.light & 0x01;

        if((curLightState.indicatorCounter % curLightState.indicatorPeriod) == 0){
            curLightState.indl = (curControlState.indicators & 0x01) && !curLightState.indl; // left
            curLightState.indr = ((curControlState.indicators & 0x02) >> 1) && !curLightState.indr; // right
        }

        // Theft alarm: all lights flash fast, the headlight and the brake light take turns
        if(alarmActive){
            bool phase = (millis() / 150) & 1;
            curLightState.indl = phase;
            curLightState.indr = phase;
            curLightState.front = phase;
            curLightState.rear = !phase;
            curLightState.brake = !phase;
        }
    }


    digitalWrite(LED_FRONT_EN,curLightState.front);
    digitalWrite(LED_BRAKE_EN,curLightState.brake);
    digitalWrite(LED_REAR_EN,curLightState.rear);

    digitalWrite(LED_IND_L_EN,curLightState.indl);
    digitalWrite(LED_IND_R_EN,curLightState.indr);
    digitalWrite(LED_IND_LR_EN,curLightState.indl);
    digitalWrite(LED_IND_RR_EN,curLightState.indr);

    // Set indicator state on display
}

uint8_t VCU::getMotorPoles(){
    return poles;
}

float VCU::getWheelDiam(){
    return wheelDiamMM;
}



void VCU::taskFuncStatic(void * pvParameters){
    if(!instance) return;
    instance->task(pvParameters);
}
void VCU::run(){
    
    xTaskCreate(
        VCU::taskFuncStatic, // Function that should be called
        "VCU",        // Name of the task (for debugging)
        configMINIMAL_STACK_SIZE+2048,      // Stack size (bytes)
        NULL,      // Parameter to pass
        20,         // Task priority
        VCU::taskHandle       // Task handle
    );


}


VehicleControls::VehicleControls(){
    instance = this;
}

bool VehicleControls::setup(){
    return true;
}

void VehicleControls::taskFuncStatic(void * pvParameters){
    if(!instance) return;
    instance->task(pvParameters);
}

void VehicleControls::run(){
    
    xTaskCreate(
        VehicleControls::taskFuncStatic, // Function that should be called
        "VHCL",        // Name of the task (for debugging)
        configMINIMAL_STACK_SIZE+2048,      // Stack size (bytes)
        NULL,      // Parameter to pass
        17,         // Task priority
        VehicleControls::taskHandle       // Task handle
    );
}

void VehicleControls::task(void * pvParameters){

}


