#include "web/web_ui.h"
#include <ArduinoNvs.h>
#include <AsyncOTA.h>
#include "config/version.h"

// Files from src/web/site, embedded by platformio.ini (board_build.embed_txtfiles).
// The symbol name is the path with every non alphanumeric character replaced by an underscore.
#define EMBEDDED(name, symbol) extern const char name[] asm("_binary_src_web_site_" symbol "_start")
EMBEDDED(indexHtml, "index_html");
EMBEDDED(dashHtml, "dash_html");
EMBEDDED(styleCss, "style_css");
EMBEDDED(commonJs, "common_js");
EMBEDDED(i18nJs, "i18n_js");
EMBEDDED(configJs, "config_js");
EMBEDDED(dashJs, "dash_js");
EMBEDDED(manifestJson, "manifest_webmanifest");

// Binary files (board_build.embed_files): the data runs from the start symbol to the end symbol
#define EMBEDDED_BIN(name, symbol) \
    extern const uint8_t name##Start[] asm("_binary_src_web_site_" symbol "_start"); \
    extern const uint8_t name##End[] asm("_binary_src_web_site_" symbol "_end")
EMBEDDED_BIN(icon192, "icon_192_png");
EMBEDDED_BIN(icon512, "icon_512_png");
EMBEDDED_BIN(touchIcon, "apple_touch_icon_png");

VCU* WebUI::vcu = nullptr;
static VCU* theVcu = nullptr; // Handlers are plain functions and reach the VCU through this pointer
AsyncWebServer WebUI::server(80);

static const char* hostname = "hypervcu";
static const char* defaultApSsid = "Hyper VCU";
static const char* defaultApPass = "hypervcu";
static const IPAddress apIP(10, 13, 37, 1);

static const String nvskey_SSID = "SSID";
static const String nvskey_WIFIPASS = "WPASS";
static const String nvskey_APPASS = "APASS";
static const String nvskey_APSSID = "APSSID";
static const String nvskey_APHIDDEN = "APHIDE";

static uint8_t clearFpCount = 0;

// ---------- Helpers ----------

static float fin(float v){
    return isfinite(v) ? v : 0.0f;
}

// Minimal JSON string escaping for user supplied text (WiFi names, passwords)
static String jsonStr(const String& in){
    String out = "\"";
    for(size_t i = 0; i < in.length(); i++){
        char c = in[i];
        if(c == '"' || c == '\\'){ out += '\\'; out += c; }
        else if((uint8_t)c < 0x20){ out += ' '; }
        else{ out += c; }
    }
    out += '"';
    return out;
}

static void sendOk(AsyncWebServerRequest* request){
    request->send(200, "application/json", "{\"ok\":true}");
}

static void sendError(AsyncWebServerRequest* request, int code, const char* message){
    String body = "{\"ok\":false,\"error\":" + jsonStr(message) + "}";
    request->send(code, "application/json", body);
}

static void sendPage(AsyncWebServerRequest* request, const char* type, const char* content){
    AsyncWebServerResponse* response = request->beginResponse(200, type, (const uint8_t*)content, strlen(content));
    response->addHeader("Cache-Control", "no-cache"); // New firmware must not be served stale pages
    request->send(response);
}

static void sendIcon(AsyncWebServerRequest* request, const uint8_t* start, const uint8_t* end){
    AsyncWebServerResponse* response = request->beginResponse(200, "image/png", start, end - start);
    response->addHeader("Cache-Control", "max-age=86400");
    request->send(response);
}

// Status as a code. The web pages translate it ("last:3" means last finger id 3).
static String fingerStatus(FingerprintReader* fp){
    FingerprintReader::EnrollStep step = fp->getEnrollState();
    if(step != FingerprintReader::EnrollStep::none){
        switch(step){
            case FingerprintReader::EnrollStep::started: return "enroll_start";
            case FingerprintReader::EnrollStep::waitfirst: return "enroll_first";
            case FingerprintReader::EnrollStep::waitremove: return "enroll_remove";
            case FingerprintReader::EnrollStep::waitsecond: return "enroll_second";
            case FingerprintReader::EnrollStep::processing: return "enroll_processing";
            case FingerprintReader::EnrollStep::success: return "enroll_success";
            case FingerprintReader::EnrollStep::error: return "enroll_error";
            default: break;
        }
    }
    int32_t last = fp->getLastFingerState();
    if(last >= 0){
        return "last:" + String(last);
    }
    int32_t err = -last;
    if(err == FINGERPRINT_NOFINGER) return "nofinger";
    if(err == FINGERPRINT_PACKETRECIEVEERR) return "comm";
    if(err == FINGERPRINT_NOTFOUND) return "unknown";
    if(err == FINGERPRINT_IMAGEFAIL || err == FINGERPRINT_INVALIDIMAGE || err == FINGERPRINT_FEATUREFAIL || err == FINGERPRINT_IMAGEMESS) return "imaging";
    return "error:" + String(err);
}

// ---------- API: firmware version ----------

static void handleInfo(AsyncWebServerRequest* request){
    char buf[200];
    snprintf(buf, sizeof(buf), "{\"version\":\"%s\",\"edition\":\"%s\",\"build\":\"%s\",\"date\":\"%s\",\"upstream\":\"%s\"}",
        VERSIONSTR, VERSION_EDITION, BUILD_GIT, BUILD_DATE, VERSION_UPSTREAM);
    request->send(200, "application/json", buf);
}

// ---------- API: diagnosis ----------

static void handleDiag(AsyncWebServerRequest* request){
    VCU* v = theVcu;
    bool apMode = WiFi.getMode() == WIFI_AP;
    BMS* bms = v->controls.getBMS();
    FingerprintReader* fp = v->fingerprint;
    String json;
    json.reserve(3000);
    char buf[320];
    snprintf(buf, sizeof(buf),
        "{\"up\":%lu,\"reset\":\"%s\",\"heapFree\":%u,\"heapMin\":%u,\"heapSize\":%u,\"model\":\"%s\",\"rev\":%d,\"cpu\":%u,\"flashKb\":%u,\"chipTemp\":%.1f,",
        (unsigned long)(millis() / 1000), VCU::resetReasonText(), (unsigned)ESP.getFreeHeap(), (unsigned)ESP.getMinFreeHeap(), (unsigned)ESP.getHeapSize(),
        ESP.getChipModel(), (int)ESP.getChipRevision(), (unsigned)ESP.getCpuFreqMHz(), (unsigned)(ESP.getFlashChipSize() / 1024), fin(temperatureRead()));
    json += buf;
    json += "\"wifi\":{\"mode\":\"";
    json += apMode ? "ap" : "sta";
    json += "\",\"ssid\":" + jsonStr(apMode ? WiFi.softAPSSID() : WiFi.SSID());
    json += ",\"ip\":\"" + (apMode ? WiFi.softAPIP().toString() : WiFi.localIP().toString()) + "\"";
    snprintf(buf, sizeof(buf), ",\"rssi\":%d,\"clients\":%d},", apMode ? 0 : WiFi.RSSI(), apMode ? WiFi.softAPgetStationNum() : 0);
    json += buf;
    snprintf(buf, sizeof(buf),
        "\"vesc\":{\"ok\":%d,\"fwMajor\":%d,\"fwMinor\":%d,\"fault\":%d,\"wheelMm\":%.0f,\"poles\":%u},"
        "\"bms\":%d,\"display\":%d,\"fp\":%d,\"locked\":%d,\"alarms\":%lu,\"log\":[",
        v->vescOk, v->vesc.fw_version.major, v->vesc.fw_version.minor, v->vescOk ? (int)v->vesc.data.error : 0,
        fin(v->getWheelDiam()), (unsigned)v->getMotorPoles(),
        bms && bms->getBmsConnected(), v->getControlState().connected, fp && fp->getConnected(), v->locked, (unsigned long)v->alarmCount);
    json += buf;
    VCU::LogEntry entries[VCU::LOG_SIZE];
    uint8_t n = v->copyLog(entries, VCU::LOG_SIZE);
    for(uint8_t i = 0; i < n; i++){
        snprintf(buf, sizeof(buf), "%s{\"t\":%lu,\"m\":", i ? "," : "", (unsigned long)entries[i].sec);
        json += buf;
        json += jsonStr(entries[i].text);
        json += "}";
    }
    json += "]}";
    request->send(200, "application/json", json);
}

// ---------- API: live state ----------

static void handleState(AsyncWebServerRequest* request){
    VCU* v = theVcu;
    BMS* bms = v->controls.getBMS();
    bool bmsOk = bms && bms->getBmsConnected();
    packBasicInfoStruct basic = {};
    packCellInfoStruct cells = {};
    if(bmsOk){
        basic = bms->getBmsBasicData();
        cells = bms->getBmsCellData();
    }
    const VehicleControls::ControlState& ctl = v->getControlState();
    float maxKmh = v->curDriveMode ? v->curDriveMode->maxSpeed : 0;
    float maxA = v->curDriveMode ? v->curDriveMode->maxCurrent : 0;
    if(v->policeActive) maxKmh = min(maxKmh, VCU::POLICE_KMH);
    if(v->valetActive){
        maxKmh = min(maxKmh, v->valetSpeedKmh); // The dial scale follows the valet limit
        maxA = min(maxA, v->valetMaxCurrent);
    }
    float volt = fin(v->vesc.data.inpVoltage);
    float ibat = fin(v->vesc.data.avgInputCurrent);
    FingerprintReader* fp = v->fingerprint;
    bool fpOk = fp && fp->getConnected();

    String json;
    json.reserve(1400);
    char buf[512];
    snprintf(buf, sizeof(buf),
        "{\"up\":%lu,\"vesc\":%d,\"bms\":%d,\"locked\":%d,\"master\":%d,\"zero\":%d,\"conn\":%d,"
        "\"mode\":%u,\"walk\":%u,\"brake\":%u,\"ind\":%u,\"light\":%u,\"thr\":%.2f,"
        "\"kmh\":%.1f,\"maxKmh\":%.0f,\"maxA\":%.0f,\"duty\":%.3f,",
        (unsigned long)(millis() / 1000), v->vescOk, bmsOk, v->locked, v->masterMode, v->zerostart, ctl.connected,
        ctl.mode, ctl.specialmode, ctl.brake, ctl.indicators, ctl.light, fin(ctl.throttle),
        fin(v->getSpeedKmh()), maxKmh, maxA, fin(v->vesc.data.dutyCycleNow));
    json += buf;
    snprintf(buf, sizeof(buf),
        "\"volt\":%.2f,\"ibat\":%.2f,\"imot\":%.2f,\"watt\":%.0f,"
        "\"tfet\":%.1f,\"tmot\":%.1f,\"tmotWarn\":%.0f,\"tfetWarn\":%.0f,\"fault\":%d,",
        volt, ibat, fin(v->vesc.data.avgMotorCurrent), fin(v->getPowerW()),
        fin(v->vesc.data.tempMosfet), fin(v->vesc.data.tempMotor), v->warnTempMot, v->warnTempMos, (int)v->vesc.data.error);
    json += buf;
    snprintf(buf, sizeof(buf),
        "\"soc\":%u,\"remWh\":%.0f,\"bvolt\":%.2f,\"bamp\":%.2f,\"bmsTemp\":%.1f,"
        "\"whkm\":%.1f,\"range\":%.1f,\"err\":%u,",
        basic.CapacityRemainPercent, fin(v->getRemainingWh()), basic.Volts / 1000.0f, basic.Amps / 1000.0f, basic.Temp1 / 10.0f,
        fin(v->getWhPerKm()), fin(v->getRangeKm()), v->controls.currentDisplay.errors);
    json += buf;
    snprintf(buf, sizeof(buf),
        "\"odo\":%.2f,\"trkm\":%.2f,\"trwh\":%.1f,\"trs\":%lu,\"trmax\":%.1f,",
        fin(v->getOdoKm()), fin(v->getTripKm()), fin(v->getTripWh()), (unsigned long)v->getTripSeconds(), fin(v->getTripMaxKmh()));
    json += buf;
    snprintf(buf, sizeof(buf), "\"alarm\":%d,\"alarms\":%lu,\"valet\":%d,\"cruise\":%.0f,\"fprof\":%d,\"fwOk\":%d,\"fwLim\":%d,\"pkw\":%.0f,\"dispOff\":%d,\"police\":%d,",
        v->alarmActive, (unsigned long)v->alarmCount, v->valetActive, fin(v->getCruiseKmh()), v->fingerProfile, v->fwAvailable, v->isFwLimited(),
        fin(v->getPeakW()), v->controls.displayBlank ? 1 : 0, v->policeActive);
    json += buf;

    json += "\"cells\":[";
    for(uint8_t i = 0; i < cells.NumOfCells; i++){
        snprintf(buf, sizeof(buf), "%s%.3f", i ? "," : "", cells.CellVolt[i] / 1000.0f);
        json += buf;
    }
    json += "],";

    int8_t pid = v->getActiveProfile();
    bool isCustom = pid >= (int8_t)(VCU::NUMDRIVESUBMODES * VCU::NUMDRIVEMODES);
    const char* pname = "";
    if(isCustom) pname = v->customModes[pid - VCU::NUMDRIVESUBMODES * VCU::NUMDRIVEMODES].name; // Name of the profile
    else if(pid >= 0 && v->curDriveMode) pname = v->curDriveMode->name;
    json += "\"odoPend\":" + String(v->getOdoPendingKm(), 1) + ",\"odoLeft\":" + String((v->getOdoPendingMs() + 999) / 1000) + ",";
    json += "\"pid\":" + String(pid) + ",\"pname\":" + jsonStr(pname);
    json += ",\"gname\":" + jsonStr(isCustom && v->curDriveMode ? v->curDriveMode->name : "") + ","; // Own name of the gear in an own profile

    snprintf(buf, sizeof(buf),
        "\"target\":%.1f,\"perr\":%.2f,\"ierr\":%.1f,\"derr\":%.2f,\"fpPresent\":%d,\"fp\":",
        fin(v->lastCurrent), fin(v->speedPv), fin(v->speedIv), fin(v->speedDv), fpOk);
    json += buf;
    json += jsonStr(fpOk ? fingerStatus(fp) : String(""));
    json += "}";

    request->send(200, "application/json", json);
}

// ---------- API: drive mode configuration ----------

static String modeJson(const VCU::DriveMode& d){
    char buf[144];
    snprintf(buf, sizeof(buf), "{\"cur\":%.1f,\"spd\":%.1f,\"cm\":%d,\"zs\":%d,\"crv\":%d,\"rmp\":%.1f,\"fw\":%d,\"name\":",
        d.maxCurrent, d.maxSpeed, d.currentMode, d.zeroStart, (int)lroundf(d.throttleCurve * 100.0f), d.throttleRamp, d.fwOff ? 0 : 1);
    String json = buf;
    json += jsonStr(d.name);
    json += "}";
    return json;
}

// An own profile: name, shortcut and its 3 gears
static String customJson(const VCU::CustomProfile& p){
    char buf[24];
    snprintf(buf, sizeof(buf), "{\"en\":%d,\"name\":", p.enabled);
    String json = buf;
    json += jsonStr(p.name);
    json += ",\"combo\":\"" + VCU::shortcutToString(p.combo) + "\",\"gears\":[";
    for(uint8_t g = 0; g < VCU::NUMDRIVEMODES; g++){
        if(g) json += ",";
        json += modeJson(p.gears[g]);
    }
    json += "]}";
    return json;
}

static void handleConfigGet(AsyncWebServerRequest* request){
    VCU* v = theVcu;
    String json = "{\"modes\":[";
    char buf[160];
    for(uint8_t m = 0; m < VCU::NUMDRIVESUBMODES; m++){
        json += m ? ",[" : "[";
        for(uint8_t i = 0; i < VCU::NUMDRIVEMODES; i++){
            if(i) json += ",";
            json += modeJson(v->driveModes[m][i]);
        }
        json += "]";
    }
    json += "],\"custom\":[";
    for(uint8_t n = 0; n < VCU::NUMCUSTOMPROFILES; n++){
        if(n) json += ",";
        json += customJson(v->customModes[n]);
    }
    json += "],\"masterCombo\":\"" + VCU::shortcutToString(v->masterCombo) + "\",";
    json += "\"policeCombo\":\"" + VCU::shortcutToString(v->policeCombo) + "\",";
    snprintf(buf, sizeof(buf), "\"comboGap\":%u,\"comboMinInputs\":%u,\"comboMaxInputs\":%u,\"maxSteps\":%u,", v->comboGapMs, VCU::COMBO_MIN_INPUTS, VCU::COMBO_MAX_INPUTS, VCU::SHORTCUT_MAX_STEPS);
    json += buf;
    snprintf(buf, sizeof(buf), "\"alarm\":{\"en\":%d,\"spd\":%.1f,\"dur\":%u},", v->alarmEnabled, v->alarmSpeedKmh, v->alarmSeconds);
    json += buf;
    snprintf(buf, sizeof(buf), "\"valet\":{\"on\":%d,\"spd\":%.1f,\"cur\":%.0f},\"cruise\":{\"en\":%d,\"hold\":%.1f,\"min\":%.0f},",
        v->valetActive, v->valetSpeedKmh, v->valetMaxCurrent, v->cruiseEnabled, v->cruiseHoldS, v->cruiseMinKmh);
    json += buf;
    json += "\"fmap\":\"" + v->fingerMapToString() + "\",";
    snprintf(buf, sizeof(buf), "\"pid\":{\"p\":%.2f,\"i\":%.2f,\"d\":%.2f,", v->speedP, v->speedI, v->speedD);
    json += buf;
    snprintf(buf, sizeof(buf), "\"ilim\":%.0f,\"ilimneg\":%.0f},", v->speedIlim, v->speedIlimneg);
    json += buf;
    snprintf(buf, sizeof(buf), "\"brake\":{\"reg\":%.1f,\"off\":%.1f,\"ramp\":%.1f},\"stock\":[", v->brakeCurrent, v->offThrottleBrake, v->brakeRamp);
    json += buf;
    for(uint8_t i = 0; i < VCU::NUMDRIVEMODES; i++){
        const VCU::DriveMode& d = v->stockModes[i];
        snprintf(buf, sizeof(buf), "%s{\"cur\":%.1f,\"spd\":%.1f,\"cm\":%d,\"zs\":%d,\"crv\":%d,\"rmp\":%.1f,\"fw\":%d}", i ? "," : "", d.maxCurrent, d.maxSpeed, d.currentMode, d.zeroStart,
            (int)lroundf(d.throttleCurve * 100.0f), d.throttleRamp, d.fwOff ? 0 : 1);
        json += buf;
    }
    json += "]}";
    request->send(200, "application/json", json);
}

// Result of applying one setting
enum ApplyResult { APPLY_UNKNOWN = 0, APPLY_OK = 1, APPLY_CONFLICT = 2 };

// A profile that is switched off or removed must not stay active
static void leaveProfile(VCU* v, int idx){
    bool hit = v->activeCustom == idx || v->fingerProfile == idx;
    if(v->activeCustom == idx) v->activeCustom = -1;
    if(v->fingerProfile == idx) v->fingerProfile = -1;
    if(!hit) return;
    VehicleControls::ControlState cs = v->getControlState();
    if(cs.mode) v->updateDriveMode(cs, v->masterMode ? 1 : 0);
    else v->curDriveMode = nullptr;
}

static bool setModeField(VCU::DriveMode& d, const char* field, const String& value){
    float f = value.toFloat();
    if(!strcmp(field, "cur")){ d.maxCurrent = constrain(f, 0.0f, 100.0f); return true; }
    if(!strcmp(field, "spd")){ d.maxSpeed = constrain(f, 0.0f, 100.0f); return true; }
    if(!strcmp(field, "cm")){ d.currentMode = f != 0; return true; }
    if(!strcmp(field, "zs")){ d.zeroStart = f != 0; return true; }
    if(!strcmp(field, "crv")){ d.throttleCurve = constrain(f / 100.0f, -1.0f, 1.0f); return true; }
    if(!strcmp(field, "rmp")){ d.throttleRamp = constrain(f, 0.0f, 5.0f); return true; }
    if(!strcmp(field, "fw")){ d.fwOff = f == 0; return true; }
    if(!strcmp(field, "name")){ VCU::setProfileName(d.name, value.c_str()); return true; }
    return false;
}

// Applies one "key=value" pair.
static ApplyResult applyConfigParam(VCU* v, const String& key, const String& value){
    float f = value.toFloat();
    int set, idx;
    char field[8];
    if(sscanf(key.c_str(), "m%d_%d_%7s", &set, &idx, field) == 3 && set >= 0 && set < VCU::NUMDRIVESUBMODES && idx >= 0 && idx < VCU::NUMDRIVEMODES){
        return setModeField(v->driveModes[set][idx], field, value) ? APPLY_OK : APPLY_UNKNOWN;
    }
    // Gears of the own profiles: c<slot>_<gear>_<field>
    int gear;
    if(sscanf(key.c_str(), "c%d_%d_%7s", &idx, &gear, field) == 3 && idx >= 0 && idx < VCU::NUMCUSTOMPROFILES && gear >= 0 && gear < VCU::NUMDRIVEMODES){
        return setModeField(v->customModes[idx].gears[gear], field, value) ? APPLY_OK : APPLY_UNKNOWN;
    }
    // Own profiles: c<slot>_<field>
    if(sscanf(key.c_str(), "c%d_%7s", &idx, field) == 2 && idx >= 0 && idx < VCU::NUMCUSTOMPROFILES){
        VCU::CustomProfile& p = v->customModes[idx];
        if(!strcmp(field, "en")){
            if(f != 0){
                p.enabled = true;
            }else{
                leaveProfile(v, idx);
                v->dropFingerRules(idx);
                p.enabled = false; // The slot is reset so it starts clean when it is added again
                memset(&p.combo, 0, sizeof(p.combo));
                p.name[0] = 0;
                for(uint8_t g = 0; g < VCU::NUMDRIVEMODES; g++){
                    memset(&p.gears[g], 0, sizeof(VCU::DriveMode));
                    p.gears[g].maxCurrent = 20;
                    p.gears[g].maxSpeed = 15;
                }
            }
            return APPLY_OK;
        }
        if(!strcmp(field, "combo")){
            VCU::Shortcut sc;
            if(!VCU::parseShortcut(value.c_str(), sc)) return APPLY_UNKNOWN;
            if(!v->comboFree(sc, idx, false)) return APPLY_CONFLICT;
            p.combo = sc;
            return APPLY_OK;
        }
        if(!strcmp(field, "name")){ VCU::setProfileName(p.name, value.c_str()); return APPLY_OK; }
        return APPLY_UNKNOWN;
    }
    if(key == "police_combo"){
        VCU::Shortcut sc;
        if(!VCU::parseShortcut(value.c_str(), sc)) return APPLY_UNKNOWN;
        if(!v->comboFree(sc, -1, false, true)) return APPLY_CONFLICT;
        v->policeCombo = sc;
        return APPLY_OK;
    }
    if(key == "master_combo"){
        VCU::Shortcut sc;
        if(!VCU::parseShortcut(value.c_str(), sc)) return APPLY_UNKNOWN;
        if(!v->comboFree(sc, -1, true)) return APPLY_CONFLICT;
        v->masterCombo = sc;
        return APPLY_OK;
    }
    if(key == "alarm_en"){ v->alarmEnabled = f != 0; return APPLY_OK; }
    if(key == "alarm_spd"){ v->alarmSpeedKmh = constrain(f, 0.3f, 10.0f); return APPLY_OK; }
    if(key == "alarm_dur"){ v->alarmSeconds = constrain((int)f, 5, 300); return APPLY_OK; }
    if(key == "display_off"){ v->setDisplayOff(f != 0); return APPLY_OK; }
    if(key == "valet_on"){ v->setValet(f != 0); return APPLY_OK; }
    if(key == "valet_spd"){ v->valetSpeedKmh = constrain(f, 3.0f, 40.0f); return APPLY_OK; }
    if(key == "valet_cur"){ v->valetMaxCurrent = constrain(f, 3.0f, 100.0f); return APPLY_OK; }
    if(key == "cruise_en"){ v->cruiseEnabled = f != 0; return APPLY_OK; }
    if(key == "cruise_hold"){ v->cruiseHoldS = constrain(f, 1.5f, 10.0f); return APPLY_OK; }
    if(key == "cruise_min"){ v->cruiseMinKmh = constrain(f, 5.0f, 30.0f); return APPLY_OK; }
    if(key == "fmap"){ return v->setFingerMap(value.c_str()) ? APPLY_OK : APPLY_UNKNOWN; }
    if(key == "combo_gap"){ v->comboGapMs = constrain((int)f, 300, 3000); return APPLY_OK; }
    if(key == "pid_p"){ v->speedP = constrain(f, 0.0f, 2000.0f); return APPLY_OK; }
    if(key == "pid_i"){ v->speedI = constrain(f, 0.0f, 2000.0f); return APPLY_OK; }
    if(key == "pid_d"){ v->speedD = constrain(f, 0.0f, 2000.0f); return APPLY_OK; }
    if(key == "pid_ilim"){ v->speedIlim = f; return APPLY_OK; }
    if(key == "pid_ilimneg"){ v->speedIlimneg = f; return APPLY_OK; }
    if(key == "brk_reg"){ v->brakeCurrent = constrain(f, 0.0f, 150.0f); return APPLY_OK; }
    if(key == "brk_off"){ v->offThrottleBrake = constrain(f, 0.0f, 150.0f); return APPLY_OK; }
    if(key == "brk_ramp"){ v->brakeRamp = constrain(f, 0.0f, 250.0f); return APPLY_OK; }
    return APPLY_UNKNOWN;
}

static void handleConfigPost(AsyncWebServerRequest* request){
    VCU* v = theVcu;
    bool any = false;
    for(size_t i = 0; i < request->params(); i++){
        const AsyncWebParameter* p = request->getParam(i);
        if(!p->isPost()) continue;
        ApplyResult r = applyConfigParam(v, p->name(), p->value());
        if(r == APPLY_CONFLICT){
            sendError(request, 409, "Shortcut already used");
            return;
        }
        if(r != APPLY_OK){
            sendError(request, 400, "Unknown setting");
            return;
        }
        any = true;
    }
    if(!any){
        sendError(request, 400, "No setting sent");
        return;
    }
    sendOk(request);
}

// ---------- API: WiFi, fingerprint, system ----------

static void handleWifiGet(AsyncWebServerRequest* request){
    String json = "{\"ssid\":" + jsonStr(NVS.getString(nvskey_SSID, ""));
    json += ",\"pass\":" + jsonStr(NVS.getString(nvskey_WIFIPASS, ""));
    json += ",\"apssid\":" + jsonStr(NVS.getString(nvskey_APSSID, defaultApSsid));
    json += ",\"appass\":" + jsonStr(NVS.getString(nvskey_APPASS, defaultApPass));
    json += ",\"hidden\":" + String(NVS.getInt(nvskey_APHIDDEN, 0) ? 1 : 0) + "}";
    request->send(200, "application/json", json);
}

static void handleWifiPost(AsyncWebServerRequest* request){
    auto param = [&](const char* name) -> String {
        return request->hasParam(name, true) ? request->getParam(name, true)->value() : String("");
    };
    String ssid = param("ssid"), pass = param("pass"), apssid = param("apssid"), appass = param("appass");
    if(apssid.isEmpty()){
        sendError(request, 400, "The access point needs a name");
        return;
    }
    if(appass.length() > 0 && appass.length() < 8){
        sendError(request, 400, "The access point password needs at least 8 characters");
        return;
    }
    bool ok = NVS.setString(nvskey_SSID, ssid, false);
    ok &= NVS.setString(nvskey_WIFIPASS, pass, false);
    ok &= NVS.setString(nvskey_APSSID, apssid, false);
    ok &= NVS.setString(nvskey_APPASS, appass, false);
    ok &= NVS.setInt(nvskey_APHIDDEN, static_cast<int64_t>(param("hidden").toInt() ? 1 : 0), false);
    ok &= NVS.commit();
    if(ok) sendOk(request);
    else sendError(request, 500, "Writing to flash failed");
}

static void handleFingerprint(AsyncWebServerRequest* request, const String& action){
    VCU* v = theVcu;
    FingerprintReader* fp = v->fingerprint;
    if(!fp || !fp->getConnected()){
        sendError(request, 409, "No fingerprint reader connected");
        return;
    }
    int slot = request->hasParam("slot", true) ? request->getParam("slot", true)->value().toInt() : 0;
    slot = constrain(slot, 0, 300);
    if(action == "add"){
        fp->startEnrollment(slot); // Runs in the fingerprint task
    }else if(action == "delete"){
        fp->deleteFinger(slot);
    }else if(action == "clear"){
        fp->clearAllFingers();
    }else{
        sendError(request, 404, "Unknown action");
        return;
    }
    sendOk(request);
}

static void restartLater(void*){
    vTaskDelay(pdMS_TO_TICKS(600));
    esp_restart();
}

// ---------- Setup ----------

void WebUI::setupWifi(){
    WiFi.setHostname(hostname);

    // Try to join the stored network first
    String wifissid = NVS.getString(nvskey_SSID, "");
    String wifipass = NVS.getString(nvskey_WIFIPASS, "");
    if(!wifissid.isEmpty()){
        WiFi.begin(wifissid, wifipass);
        Serial.print("Joining stored WiFi network");
        uint8_t timeout = 10;
        do{
            vTaskDelay(500);
            Serial.print(".");
            timeout--;
        }while(timeout && WiFi.status() != WL_CONNECTED);
        Serial.println();
    }

    // Not connected: open the own access point
    if(WiFi.status() != WL_CONNECTED){
        Serial.println("Starting access point");
        WiFi.mode(WIFI_AP);
        vTaskDelay(100);
        WiFi.softAPConfig(apIP, apIP, IPAddress(255, 255, 255, 0));
        String apPass = NVS.getString(nvskey_APPASS, defaultApPass);
        String apSsid = NVS.getString(nvskey_APSSID, defaultApSsid);
        int apHidden = NVS.getInt(nvskey_APHIDDEN, 0);
        WiFi.softAP(apSsid, apPass, 11, apHidden);
    }else if(!MDNS.begin(hostname)){
        Serial.println("Error setting up MDNS responder");
    }

    bool apMode = WiFi.getMode() == WIFI_AP;
    Serial.print(apMode ? "Access point IP: " : "Client IP: ");
    Serial.println(apMode ? WiFi.softAPIP() : WiFi.localIP());
}

void WebUI::setupPages(){
    server.on("/", HTTP_GET, [](AsyncWebServerRequest* r){ sendPage(r, "text/html", indexHtml); });
    server.on("/index.html", HTTP_GET, [](AsyncWebServerRequest* r){ sendPage(r, "text/html", indexHtml); });
    server.on("/dash", HTTP_GET, [](AsyncWebServerRequest* r){ sendPage(r, "text/html", dashHtml); });
    server.on("/dash.html", HTTP_GET, [](AsyncWebServerRequest* r){ sendPage(r, "text/html", dashHtml); });
    server.on("/style.css", HTTP_GET, [](AsyncWebServerRequest* r){ sendPage(r, "text/css", styleCss); });
    server.on("/common.js", HTTP_GET, [](AsyncWebServerRequest* r){ sendPage(r, "application/javascript", commonJs); });
    server.on("/i18n.js", HTTP_GET, [](AsyncWebServerRequest* r){ sendPage(r, "application/javascript", i18nJs); });
    server.on("/config.js", HTTP_GET, [](AsyncWebServerRequest* r){ sendPage(r, "application/javascript", configJs); });
    server.on("/dash.js", HTTP_GET, [](AsyncWebServerRequest* r){ sendPage(r, "application/javascript", dashJs); });
    server.on("/manifest.webmanifest", HTTP_GET, [](AsyncWebServerRequest* r){ sendPage(r, "application/manifest+json", manifestJson); });
    server.on("/icon-192.png", HTTP_GET, [](AsyncWebServerRequest* r){ sendIcon(r, icon192Start, icon192End); });
    server.on("/icon-512.png", HTTP_GET, [](AsyncWebServerRequest* r){ sendIcon(r, icon512Start, icon512End); });
    server.on("/apple-touch-icon.png", HTTP_GET, [](AsyncWebServerRequest* r){ sendIcon(r, touchIconStart, touchIconEnd); });
}

void WebUI::setupApi(){
    server.on("/api/info", HTTP_GET, handleInfo);
    server.on("/api/state", HTTP_GET, handleState);
    server.on("/api/diag", HTTP_GET, handleDiag);
    server.on("/api/alarm/test", HTTP_POST, [](AsyncWebServerRequest* r){
        theVcu->startAlarmTest();
        sendOk(r);
    });
    server.on("/api/config", HTTP_GET, handleConfigGet);
    server.on("/api/config", HTTP_POST, handleConfigPost);
    server.on("/api/save", HTTP_POST, [](AsyncWebServerRequest* r){
        theVcu->saveSettings();
        theVcu->logEvent("Settings saved");
        sendOk(r);
    });
    server.on("/api/trip/reset", HTTP_POST, [](AsyncWebServerRequest* r){
        theVcu->resetTrip();
        sendOk(r);
    });
    server.on("/api/odo", HTTP_POST, [](AsyncWebServerRequest* r){
        if(!r->hasParam("km", true)){
            sendError(r, 400, "No distance sent");
            return;
        }
        float km = r->getParam("km", true)->value().toFloat();
        if(km < 0) theVcu->cancelOdoKm();
        else theVcu->requestOdoKm(km); // Counts after the shortcut on the scooter
        sendOk(r);
    });
    server.on("/api/wifi", HTTP_GET, handleWifiGet);
    server.on("/api/wifi", HTTP_POST, handleWifiPost);
    server.on("/api/fp/add", HTTP_POST, [](AsyncWebServerRequest* r){ handleFingerprint(r, "add"); });
    server.on("/api/fp/delete", HTTP_POST, [](AsyncWebServerRequest* r){ handleFingerprint(r, "delete"); });
    server.on("/api/fp/clear", HTTP_POST, [](AsyncWebServerRequest* r){ handleFingerprint(r, "clear"); });
    server.on("/api/reboot", HTTP_POST, [](AsyncWebServerRequest* r){
        sendOk(r);
        xTaskCreate(restartLater, "reboot", 2048, NULL, 1, NULL);
    });
}

void WebUI::setup(VCU* vcu){
    WebUI::vcu = vcu;
    theVcu = vcu;
    setupWifi();
    setupPages();
    setupApi();
    server.onNotFound([](AsyncWebServerRequest* r){ r->send(404, "text/plain", "Not found"); });
    server.begin();
    AsyncOTA.begin(&server); // Firmware upload at /ota
}
