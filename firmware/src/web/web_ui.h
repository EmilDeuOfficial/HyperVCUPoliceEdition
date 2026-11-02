#ifndef web_ui_H_
#define web_ui_H_

#include <ESPAsyncWebServer.h>
#include <ESPmDNS.h>
#include <WiFi.h>

#include "vcu/vcu.h"

// WiFi setup and the web interface.
// The pages (src/web/site) are embedded into the firmware. The JSON API under /api/ feeds them.
class WebUI{
public:
    static void setup(VCU* vcu);

private:
    static void setupWifi();
    static void setupPages();
    static void setupApi();

    static VCU* vcu;
    static AsyncWebServer server;
};

#endif
