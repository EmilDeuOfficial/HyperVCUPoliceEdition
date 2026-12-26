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
// NVS key of "field weakening off" of a built in mode
static String fwKey(uint8_t set, uint8_t idx){
    return "FW" + String(set) + String(idx);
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
    memset(&policeCombo, 0, sizeof(policeCombo));
    policeCombo.len = 2; // Brake lever 3 times, then right indicator
    policeCombo.type[0] = STEP_BRAKE; policeCombo.count[0] = 3;
    policeCombo.type[1] = STEP_RIGHT; policeCombo.count[1] = 1;
    memset(&odoCombo, 0, sizeof(odoCombo));
    odoCombo.len = 2; // Confirms a new odometer value: brake lever 3 times, then left indicator
    odoCombo.type[0] = STEP_BRAKE; odoCombo.count[0] = 3;
    odoCombo.type[1] = STEP_LEFT;  odoCombo.count[1] = 1;
    memset(customModes, 0, sizeof(customModes));
    for(uint8_t n = 0;n<NUMCUSTOMPROFILES;n++){
        for(uint8_t g = 0;g<NUMDRIVEMODES;g++){
            customModes[n].gears[g].maxCurrent = 20;
            customModes[n].gears[g].maxSpeed = 15;
        }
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
            NVS.setInt(fwKey(m,i),driveModes[m][i].fwOff ? 1 : 0,false);
        }
    }
    for(uint8_t n = 0;n<NUMCUSTOMPROFILES;n++){
        String k = "CU" + String(n);
        const CustomProfile& p = customModes[n];
        NVS.setInt(k + "EN",p.enabled ? 1 : 0,false);
        NVS.setString(k + "NAM",String(p.name),false);
        NVS.setString(k + "CMB",shortcutToString(p.combo),false);
        for(uint8_t g = 0;g<NUMDRIVEMODES;g++){
            String kg = k + "G" + String(g);
            const DriveMode& d = p.gears[g];
            NVS.setFloat(kg + "CUR",d.maxCurrent,false);
            NVS.setFloat(kg + "SPD",d.maxSpeed,false);
            NVS.setInt(kg + "MOD",(d.currentMode ? 1 : 0) | (d.zeroStart ? 0b10 : 0),false);
            NVS.setString(kg + "NAM",String(d.name),false);
            NVS.setFloat(kg + "CRV",d.throttleCurve,false);
            NVS.setFloat(kg + "RMP",d.throttleRamp,false);
            NVS.setInt(kg + "FWO",d.fwOff ? 1 : 0,false);
        }
    }
    NVS.setString("FMAP",fingerMapToString(),false);
    NVS.setFloat("VLSPD",valetSpeedKmh,false);
    NVS.setFloat("VLCUR",valetMaxCurrent,false);
    NVS.setInt("CREN",cruiseEnabled ? 1 : 0,false);
    NVS.setFloat("CRHLD",cruiseHoldS,false);
    NVS.setFloat("CRMIN",cruiseMinKmh,false);
    NVS.setInt("ALEN",alarmEnabled ? 1 : 0,false);
    NVS.setFloat("ALSPD",alarmSpeedKmh,false);
    NVS.setInt("ALDUR",alarmSeconds,false);
    NVS.setString("MCMB",shortcutToString(masterCombo),false);
    NVS.setString("PCMB",shortcutToString(policeCombo),false);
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
            driveModes[m][i].fwOff = NVS.getInt(fwKey(m,i),0) != 0;
        }
    }
    for(uint8_t n = 0;n<NUMCUSTOMPROFILES;n++){
        String k = "CU" + String(n);
        CustomProfile& p = customModes[n];
        p.enabled = NVS.getInt(k + "EN",0) != 0;
        setProfileName(p.name,NVS.getString(k + "NAM","").c_str());
        if(!parseShortcut(NVS.getString(k + "CMB","").c_str(),p.combo)){
            memset(&p.combo,0,sizeof(p.combo));
        }
        // Older versions stored one setting for the whole profile (key without G). It becomes the default of all 3 gears.
        float oldCur = NVS.getFloat(k + "CUR",p.gears[0].maxCurrent);
        float oldSpd = NVS.getFloat(k + "SPD",p.gears[0].maxSpeed);
        int16_t oldMod = NVS.getInt(k + "MOD",0);
        float oldCrv = NVS.getFloat(k + "CRV",0.0f);
        float oldRmp = NVS.getFloat(k + "RMP",0.0f);
        for(uint8_t g = 0;g<NUMDRIVEMODES;g++){
            String kg = k + "G" + String(g);
            DriveMode& d = p.gears[g];
            d.maxCurrent = NVS.getFloat(kg + "CUR",oldCur);
            d.maxSpeed = NVS.getFloat(kg + "SPD",oldSpd);
            int16_t modeSetting = NVS.getInt(kg + "MOD",oldMod);
            d.currentMode = (modeSetting & 0b1) != 0;
            d.zeroStart = (modeSetting & 0b10) != 0;
            setProfileName(d.name,NVS.getString(kg + "NAM","").c_str());
            d.throttleCurve = constrain(NVS.getFloat(kg + "CRV",oldCrv),-1.0f,1.0f);
            d.throttleRamp = constrain(NVS.getFloat(kg + "RMP",oldRmp),0.0f,5.0f);
            d.fwOff = NVS.getInt(kg + "FWO",0) != 0;
        }
    }
    if(!setFingerMap(NVS.getString("FMAP","").c_str())) fingerMapCount = 0;
    valetActive = NVS.getInt("VLON",0) != 0;
    controls.displayBlank = NVS.getInt("DOFF",0) != 0;
    valetSpeedKmh = constrain(NVS.getFloat("VLSPD",valetSpeedKmh),3.0f,40.0f);
    valetMaxCurrent = constrain(NVS.getFloat("VLCUR",valetMaxCurrent),3.0f,100.0f);
    cruiseEnabled = NVS.getInt("CREN",0) != 0;
    cruiseHoldS = constrain(NVS.getFloat("CRHLD",cruiseHoldS),1.5f,10.0f);
    cruiseMinKmh = constrain(NVS.getFloat("CRMIN",cruiseMinKmh),5.0f,30.0f);
    alarmEnabled = NVS.getInt("ALEN",1) != 0;
    alarmSpeedKmh = constrain(NVS.getFloat("ALSPD",alarmSpeedKmh),0.3f,10.0f);
    alarmSeconds = constrain((int)NVS.getInt("ALDUR",alarmSeconds),5,300);
    if(NVS.getString("PCMB","-") != "-"){ // Same rule as the master shortcut: empty means turned off
        if(!parseShortcut(NVS.getString("PCMB","").c_str(),policeCombo)){
            memset(&policeCombo,0,sizeof(policeCombo));
        }
    }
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

void VCU::setDisplayOff(bool off){
    if(controls.displayBlank == off) return;
    controls.displayBlank = off;
    NVS.setInt("DOFF", off ? 1 : 0, true); // Stored at once
    logEvent(off ? "Display screen off" : "Display screen on");
}

void VCU::resetTrip(){
    peakW = 0;
    tripKm = 0;
    tripWh = 0;
    tripMovingS = 0;
    tripMaxKmh = 0;
    saveTrip();
}

void VCU::requestOdoKm(float km){
    odoPendingUntil = millis() + ODO_CONFIRM_MS;
    odoArm = true;
    odoPendingKm = constrain(km,0.0f,999999.0f);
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
                activeCustom = -1;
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
            updateFieldWeakening();
            updateMotor();
            // controls.currentDisplay.errors &= ~VCUERR_VESCNOK;
        }else{
            controls.currentDisplay.errors |= VCUERR_VESCNOK;
            cancelCruise("VESC");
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
    peakW = max(peakW, powerW);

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
        for(uint8_t g = 0;g<NUMDRIVEMODES;g++){
            if(curDriveMode == &customModes[n].gears[g]) return NUMDRIVESUBMODES*NUMDRIVEMODES + n;
        }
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

bool VCU::comboFree(const Shortcut& s, int8_t skipSlot, bool skipMaster, bool skipPolice){
    if(s.len == 0) return true;
    if(!skipMaster && shortcutsClash(s, masterCombo)) return false;
    if(!skipPolice && shortcutsClash(s, policeCombo)) return false;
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
    if(odoArm){
        odoArm = false;
        inputCount = 0;
    }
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
    float pendingKm = getOdoPendingKm();
    if(pendingKm >= 0 && shortcutMatches(odoCombo)){ // Only listened to while a value waits
        inputCount = 0;
        odoPendingKm = -1;
        setOdoKm(pendingKm);
        logEvent("Odometer set to %.1f km",pendingKm);
        return;
    }
    if(shortcutMatches(policeCombo)){ // Works for every rider: it only restricts
        inputCount = 0;
        togglePolice(controls);
        return;
    }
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
    activeCustom = (activeCustom == (int8_t)slot) ? -1 : (int8_t)slot; // Same shortcut again: back to the normal modes
    updateDriveMode(controls,masterMode ? 1 : 0);
    if(activeCustom >= 0) logEvent("Profile %d on",slot + 1);
    else logEvent("Profile %d off",slot + 1);
}

void VCU::togglePolice(VehicleControls::ControlState& controls){
    policeActive = !policeActive;
    if(policeActive){
        policeWasBlank = this->controls.displayBlank;
        this->controls.displayBlank = false; // Not stored: the saved state of the screen stays as it was
    }else{
        this->controls.displayBlank = policeWasBlank;
    }
    updateDriveMode(controls,masterMode ? 1 : 0);
    logEvent(policeActive ? "Police mode on" : "Police mode off");
}

void VCU::updateDriveMode(VehicleControls::ControlState& newControls,uint8_t submode){
    if(newControls.mode == 0){
        return; // Should never be possible
    }
    uint8_t gear = min<uint8_t>(newControls.mode,NUMDRIVEMODES) - 1; // The mode button picks the gear of every profile
    if(policeActive){
        changeDriveMode(&driveModes[0][gear]); // Normal gears, whatever else is selected
        return;
    }
    if(activeCustom >= 0 && activeCustom < NUMCUSTOMPROFILES && customModes[activeCustom].enabled){
        changeDriveMode(&customModes[activeCustom].gears[gear]); // Started by its shortcut
        return;
    }
    if(submode == 0 && fingerProfile >= 0 && fingerProfile < NUMCUSTOMPROFILES && customModes[fingerProfile].enabled){
        changeDriveMode(&customModes[fingerProfile].gears[gear]); // The finger that unlocked brings its own profile
        return;
    }
    changeDriveMode(&driveModes[submode][gear]);
}

// ---------- Finger rules ----------

bool VCU::setFingerMap(const char* text){
    FingerRule tmp[FINGER_MAP_SIZE];
    uint8_t n = 0;
    const char* p = text;
    while(p && *p){
        int id = 0, prof = 0, used = 0;
        if(sscanf(p, "%d:%d%n", &id, &prof, &used) != 2) return false;
        if(id < 10 || id > 300 || prof < 0 || prof >= NUMCUSTOMPROFILES || n >= FINGER_MAP_SIZE) return false;
        for(uint8_t i = 0;i<n;i++){
            if(tmp[i].id == id) return false; // One rule per finger
        }
        tmp[n].id = id;
        tmp[n].profile = prof;
        n++;
        p += used;
        if(*p == ',') p++;
        else if(*p) return false;
    }
    memcpy(fingerMap, tmp, sizeof(FingerRule) * n);
    fingerMapCount = n;
    return true;
}

String VCU::fingerMapToString(){
    String r;
    for(uint8_t i = 0;i<fingerMapCount;i++){
        if(i) r += ',';
        r += String(fingerMap[i].id) + ":" + String(fingerMap[i].profile);
    }
    return r;
}

void VCU::dropFingerRules(uint8_t profile){
    uint8_t out = 0;
    for(uint8_t i = 0;i<fingerMapCount;i++){
        if(fingerMap[i].profile != profile) fingerMap[out++] = fingerMap[i];
    }
    fingerMapCount = out;
    if(fingerProfile == (int8_t)profile) fingerProfile = -1;
}

// ---------- Valet mode ----------

void VCU::setValet(bool on){
    if(valetActive == on) return;
    valetActive = on;
    NVS.setInt("VLON", on ? 1 : 0, true); // Stored at once, so a restart does not end it
    logEvent(on ? "Valet mode on" : "Valet mode off");
}

// ---------- Field weakening per gear ----------

// Sends COMM_SET_MCCONF_TEMP with the limits read from the VESC and only the max duty changed. The VESC library has no
// function for it, so the packet is built here. Nothing is stored in the VESC, a restart of the VESC drops the change.
void VCU::sendTempDuty(float maxDuty){
    uint8_t payload[48];
    int32_t i = 0;
    payload[i++] = COMM_SET_MCCONF_TEMP;
    payload[i++] = 0; // store: no
    payload[i++] = 0; // forward to CAN: no
    payload[i++] = 0; // acknowledge: no
    payload[i++] = 0; // divide by controllers: no
    buffer_append_float32_auto(payload,mcconf.l_current_min_scale,&i);
    buffer_append_float32_auto(payload,mcconf.l_current_max_scale,&i);
    buffer_append_float32_auto(payload,mcconf.l_min_erpm,&i);
    buffer_append_float32_auto(payload,mcconf.l_max_erpm,&i);
    buffer_append_float32_auto(payload,mcconf.l_min_duty,&i);
    buffer_append_float32_auto(payload,maxDuty,&i);
    buffer_append_float32_auto(payload,mcconf.l_watt_min,&i);
    buffer_append_float32_auto(payload,mcconf.l_watt_max,&i);

    uint8_t frame[64];
    int n = 0;
    uint16_t crc = crc16(payload,i);
    frame[n++] = 2;
    frame[n++] = i;
    memcpy(frame + n,payload,i);
    n += i;
    frame[n++] = (uint8_t)(crc >> 8);
    frame[n++] = (uint8_t)(crc & 0xFF);
    frame[n++] = 3;
    VESC_SERIAL.write(frame,n);
}

void VCU::updateFieldWeakening(){
    if(!fwAvailable || curDriveMode == nullptr) return; // Without a running gear the last state stays
    int8_t want = curDriveMode->fwOff ? 0 : 1;
    if(fwApplied == -1 && want == 1) return; // Nothing was changed yet: the VESC keeps its own settings
    uint32_t now = millis();
    bool changed = want != fwApplied;
    if(changed ? (now - fwLastSendMs < 300) : (now - fwLastSendMs < 5000)) return; // A lost packet is repeated every 5 s
    float maxDuty = mcconf.l_max_duty;
    if(want == 0){
        maxDuty = min(maxDuty,constrain(mcconf.foc_fw_duty_start * 0.98f,0.3f,1.0f)); // Just below the start of field weakening
    }
    sendTempDuty(maxDuty);
    fwLastSendMs = now;
    fwApplied = want;
    if(changed) logEvent(want ? "Field weakening on" : "Field weakening off");
}

// ---------- Cruise control ----------

// Controller gains in A per km/h (P) and A per km/h and second (I)
static constexpr float CRUISE_KP = 1.5f;
static constexpr float CRUISE_KI = 1.0f;
static constexpr float CRUISE_HOLD_BAND = 0.04f;   // The throttle counts as steady inside this band
static constexpr float CRUISE_CANCEL_BAND = 0.12f; // A larger change of the throttle ends cruise control
static constexpr float CRUISE_MIN_THR = 0.15f;     // Not at an almost closed throttle
static constexpr float CRUISE_MAX_DROP = 6.0f;     // km/h below the target: the rider takes over again

void VCU::cancelCruise(const char* reason){
    if(cruiseSpeed > 0) logEvent("Cruise off (%s)", reason);
    cruiseSpeed = 0;
    cruiseHoldSince = 0;
}

float VCU::updateCruise(float modeMaxSpeed, float modeMaxCurrent){
    uint32_t now = millis();
    float dt = lastCruiseMs ? min(0.1f,(now - lastCruiseMs) / 1000.0f) : 0.0f;
    lastCruiseMs = now;
    float thr = curControlState.throttle;

    if(!cruiseEnabled || curControlState.specialmode || policeActive){
        cancelCruise(policeActive ? "police" : cruiseEnabled ? "walk" : "disabled");
        return -1;
    }

    if(cruiseSpeed > 0){
        cruiseSpeed = min(cruiseSpeed, modeMaxSpeed * 0.97f); // A lower limit (mode change, valet) lowers the target too
        if(fabsf(thr - cruiseRefThr) > CRUISE_CANCEL_BAND){
            cancelCruise("throttle");
            return -1;
        }
        if(curSpeedKmh < cruiseSpeed - CRUISE_MAX_DROP){
            cancelCruise("too slow");
            return -1;
        }
        float err = cruiseSpeed - curSpeedKmh;
        cruiseCurrent = constrain(cruiseCurrent + CRUISE_KI * err * dt, 0.0f, modeMaxCurrent);
        return constrain(cruiseCurrent + CRUISE_KP * err, 0.0f, modeMaxCurrent);
    }

    // Not active: watch for a steady throttle
    bool eligible = thr >= CRUISE_MIN_THR && curSpeedKmh >= cruiseMinKmh && !curControlState.brake;
    if(!eligible){
        cruiseHoldSince = 0;
        return -1;
    }
    if(!cruiseHoldSince || fabsf(thr - cruiseRefThr) > CRUISE_HOLD_BAND){
        cruiseRefThr = thr;
        cruiseHoldSince = now;
        return -1;
    }
    if(now - cruiseHoldSince >= (uint32_t)(cruiseHoldS * 1000.0f)){
        float target = min(curSpeedKmh, modeMaxSpeed * 0.97f);
        cruiseHoldSince = now;
        if(target < cruiseMinKmh) return -1;
        cruiseSpeed = target;
        cruiseCurrent = constrain(lastCurrent, 0.0f, modeMaxCurrent); // Take over the current of the throttle without a jerk
        logEvent("Cruise on at %.0f km/h", cruiseSpeed);
        return cruiseCurrent;
    }
    return -1;
}


void VCU::changeDriveMode(DriveMode* mode){
    curDriveMode = mode;
    // Reset PID, setup limits
    speedPv = 0; speedIv = 0; speedDv = 0;

}

void VCU::fpCb(int finger){
    activeCustom = -1; // Every finger read ends a profile that was started by its shortcut
    if(finger < 0){
        // Invalid finger
        // Serial.println("Invalid finger");
        masterMode = false;
        updateDriveMode(curControlState,0);
        return;
    }else if(finger < 10){
        // Master finger
        Serial.println("Master finger");
        fingerProfile = -1;
        setValet(false); // Only a master finger ends the valet mode
        if(curControlState.mode != 0 && !locked){ // Do not enter master mode immediately
            masterMode = !masterMode;
        }
        logEvent("Finger %d (master)", finger);
    }else{
        // Valid finger
        Serial.println("Valid finger");
        masterMode = false;
        fingerProfile = -1;
        for(uint8_t i = 0;i<fingerMapCount;i++){
            if(fingerMap[i].id == finger && customModes[fingerMap[i].profile].enabled){
                fingerProfile = fingerMap[i].profile;
                break;
            }
        }
        if(fingerProfile >= 0) logEvent("Finger %d, profile %d", finger, fingerProfile + 1);
        else logEvent("Finger %d", finger);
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
        // The switch for field weakening per gear only works with FOC and a field weakening current set up in the VESC
        fwAvailable = mcconf.motor_type == MOTOR_TYPE_FOC && mcconf.foc_fw_current_max > 0.1f && mcconf.foc_fw_duty_start > 0.3f && mcconf.foc_fw_duty_start < 1.0f;
        fwApplied = -1; // A restarted VESC has lost the temporary duty limit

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
        cancelCruise("locked");
        vesc.setBrakeCurrent(lockCurrent);
        return;
    }
    if(!curControlState.connected || curControlState.mode == 0 || curDriveMode == nullptr || (((!zerostart || policeActive) && !curDriveMode->zeroStart) && (curSpeedKmh < minspeed))){
        thrRamped = 0;
        cancelCruise("stopped");
        vesc.setCurrent(0);
        return;
    }
    float current = 0;
    // Limits of the running mode. The valet mode lowers them for everybody.
    float modeMaxSpeed = curDriveMode->maxSpeed, modeMaxCurrent = curDriveMode->maxCurrent;
    if(valetActive){
        modeMaxSpeed = min(modeMaxSpeed, valetSpeedKmh);
        modeMaxCurrent = min(modeMaxCurrent, valetMaxCurrent);
    }
    if(policeActive) modeMaxSpeed = min(modeMaxSpeed, POLICE_KMH);
    if(curControlState.brake){
        thrRamped = 0; // Start the ramp again after braking
        cancelCruise("brake");
        updateBrakeCurrent(brakeCurrent); // Brake
        return;
    }else if(lastControlState.brake && !curControlState.brake){
        updateBrakeCurrent(0); // Do not brake
    }
    float thr = shapeThrottle(curControlState.throttle); // Ramp and curve of the running profile
    // Cruise control keeps the speed while the throttle stays where it is
    float cruiseA = updateCruise(modeMaxSpeed, modeMaxCurrent);
    if(cruiseA >= 0){
        speedIv = 0;
        speedDv = 0;
        updateCurrent(cruiseA);
        lastCurrent = cruiseA;
        return;
    }
    // Drive
    if(curDriveMode->currentMode){
        // Current control mode
        current = modeMaxCurrent * thr;
        static float speedLimCurrent; // Store last limited current
        if(curSpeedKmh >= modeMaxSpeed*speedLimBegin){
            double lastSpeedPv = speedPv;
            speedPv = modeMaxSpeed-curSpeedKmh;
            speedDv = speedPv-lastSpeedPv;
            if(speedLimCurrent < current || speedPv < 0){ // Only update I if less than demanded current
                speedIv += speedPv;
            }
            speedIv = max(speedIlimneg,min(speedIlim,speedIv)); // Limit
            speedLimCurrent = (speedPv * speedP + speedIv * speedI + speedDv * speedD)*speedPIDscale;
            float fadeT = min<float>(1.0f, (curSpeedKmh - modeMaxSpeed*speedLimBegin) / (modeMaxSpeed*(speedLimEnd-speedLimBegin)));
            float fadedCurrent = current*(1.0f-fadeT) + speedLimCurrent*fadeT;
            current = min<float>(current, fadedCurrent);
        }

        // vesc.setCurrent(current);

    }else{
        // Speed control mode. Target speed set by throttle
        float targetSpeed = thr * modeMaxSpeed;
        double lastSpeedPv = speedPv;
        speedPv = targetSpeed-curSpeedKmh;
        // speedDv = speedPv-lastSpeedPv; // Derivative of error
        speedDv = lastSpeed-curSpeedKmh; // Alternative based on speed possibly more effective
        speedIv += speedPv;
        speedIv = max(speedIlimneg,min(speedIlim,speedIv)); // Limit

        current = (speedPv * speedP + speedIv * speedI + speedDv * speedD)*speedPIDscale;
        
        if(curSpeedKmh > modeMaxSpeed){
            // current -= (curSpeedKmh-modeMaxSpeed) * 2;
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
  
    current = max(minLim,min(current,modeMaxCurrent));
    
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
    bool zeroNow = (zerostart && !policeActive) || curDriveMode->zeroStart;
    controls.currentDisplay.warning = (masterMode && !policeActive) || (zeroNow && (curSpeedKmh < minspeed)); // "!" only for what is in effect
}

void VCU::updateLights(){
    // Do effects
    if(!curLightState.overrideLights){
        // Brake light: flashes while the brake lever is pulled (about 4 Hz, starts with the light on)
        static uint32_t brakeSinceMs = 0;
        if(curControlState.brake){
            if(!brakeSinceMs) brakeSinceMs = millis();
            curLightState.brake = ((millis() - brakeSinceMs) / 125) % 2 == 0;
        }else{
            brakeSinceMs = 0;
            curLightState.brake = false;
        }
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


