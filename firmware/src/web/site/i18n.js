'use strict';
/* Translations for the settings app and the dashboard.
   Elements use data-i18n="key" (text), data-i18n-title="key" and data-i18n-aria="key".
   Dynamic text in the scripts uses t('key', { n: 5 }). English is the fallback for missing keys. */

const LANGS = [
  ['en', 'English'],
  ['de', 'Deutsch'],
  ['es', 'Español'],
  ['fr', 'Français'],
  ['ru', 'Русский'],
  ['zh', '中文'],
];

const I18N = {
  en: {
    linkConnecting: 'Connecting', linkOk: 'Connected', linkLost: 'No connection',
    openDashboard: 'Open dashboard', settings: 'Settings', fullscreen: 'Fullscreen',
    tabStatus: 'Status', tabModes: 'Drive modes', tabFingerprint: 'Fingerprint', tabSystem: 'System',

    cardMotor: 'Motor controller', cardBattery: 'Battery', cardVehicle: 'Vehicle', cardSpeedCtl: 'Speed controller',
    connection: 'Connection', speed: 'Speed', power: 'Power', batVoltage: 'Battery voltage', batCurrent: 'Battery current',
    motorCurrent: 'Motor current', duty: 'Duty cycle', motorTemp: 'Motor temperature', ctrlTemp: 'Controller temperature',
    faultCode: 'Fault code', warnAt: 'warn {n}',
    bms: 'BMS', charge: 'Charge', energyLeft: 'Energy left', consumption: 'Consumption', range: 'Estimated range',
    packVoltage: 'Pack voltage', packCurrent: 'Pack current', packTemp: 'Pack temperature',
    displayLink: 'Display link', driveMode: 'Drive mode', masterMode: 'Master mode', zeroOverride: 'Zero start override',
    locked: 'Locked', throttle: 'Throttle', brake: 'Brake', uptime: 'Uptime',
    currentTarget: 'Current target', pErr: 'P error', iErr: 'I error', dErr: 'D error',
    connected: 'Connected', notConnected: 'Not connected', notAvailable: 'Not available',
    noDisplayData: 'No data from display', yes: 'Yes', no: 'No', off: 'Off', pulled: 'Pulled', released: 'Released',
    uptimeValue: '{h} h {m} min',

    modesHint: 'Changes apply immediately. Use Save to flash to keep them after a restart. Stay inside the limits of the VESC and the hardware.',
    setNormal: 'Normal modes', setMaster: 'Master modes', modeN: 'Mode {n}', masterModeN: 'Master mode {n}',
    maxCurrent: 'Max current', maxSpeed: 'Max speed',
    currentThrottle: 'Current throttle mode', currentThrottleHint: 'On: the throttle sets the motor current. Off: the throttle sets the target speed.',
    zeroStart: 'Zero start', zeroStartHint: 'On: the scooter drives away from standstill without a kick.',
    stock: 'Stock', stockTitle: 'Set this mode to the behavior of the original controller', stockDone: 'Mode {n} set to stock',
    regenTitle: 'Regen braking',
    brakeRegen: 'Brake regen current', brakeRegenHint: 'Current applied while the brake lever is pulled.',
    offRegen: 'Off-throttle regen current', offRegenHint: 'Current applied when the throttle is released. 0 disables coasting regen.',
    brakeRamp: 'Brake ramp', brakeRampHint: 'How fast the brake current builds up. 0 applies it at once.',
    tuning: 'Speed controller tuning', iLimit: 'I limit (not saved)', iLimitNeg: 'I limit negative (not saved)',

    fpReader: 'Reader', fpNone: 'No fingerprint reader connected',
    fpInfo: 'Slots 0 to 9 have master permissions. All other slots are regular users.',
    fpSlot: 'Slot', fpAdd: 'Add finger', fpDelete: 'Delete finger', fpClear: 'Clear all fingers', fpClearConfirm: 'Press again to clear all',
    fpAddToast: 'Place the finger on the reader', fpDeleteToast: 'Finger deleted', fpClearToast: 'All fingers cleared',
    fpFail: 'Fingerprint command failed',
    fp_enroll_start: 'Starting enrollment...', fp_enroll_first: 'Place finger', fp_enroll_remove: 'Remove finger',
    fp_enroll_second: 'Place finger again', fp_enroll_processing: 'Processing', fp_enroll_success: 'Finger added successfully',
    fp_enroll_error: 'Error during enrollment. Try again', fp_last: 'Last finger: {n}', fp_nofinger: 'No finger',
    fp_comm: 'Communication error', fp_unknown: 'Unknown finger', fp_imaging: 'Imaging error', fp_error: 'Unknown error: {n}',

    wifiExisting: 'Existing WiFi', wifiExistingText: 'The VCU joins this network at start. Leave the name empty to always use its own access point.',
    networkName: 'Network name', password: 'Password',
    wifiAp: 'Own access point', wifiApText: 'Used when the network above is empty or not reachable.',
    hidden: 'Hidden network', wifiSave: 'Save WiFi', reboot: 'Restart VCU',
    wifiSaved: 'WiFi saved. Restart the VCU to apply it.', wifiSaveFail: 'Saving the WiFi settings failed',
    wifiPassShort: 'The access point password needs at least 8 characters', wifiLoadFail: 'Could not load the WiFi settings',
    rebooting: 'Restarting. Reconnect in a few seconds.',
    firmware: 'Firmware', fwVersion: 'Version', fwEdition: 'Edition', fwBuild: 'Build', fwBasedOn: 'Based on upstream',
    fwUpdate: 'Firmware update', fwUpdateText: 'Upload a new firmware.bin over WiFi.', fwOpenUpdater: 'Open updater',

    units: 'Speed unit',
    tabDash: 'Dashboard', dashLayout: 'Layout', dashDial: 'Speedometer size', sizeS: 'Small', sizeM: 'Medium', sizeL: 'Large', dashCols: 'Columns', colsAuto: 'Automatic', dashTurn: 'Show indicators', dashCards: 'Cards', dashCardsHint: 'Switch cards on or off and change their order. The layout applies to this device.', moveUp: 'Move up', moveDown: 'Move down', dashReset: 'Reset layout',
    dMax: 'Max {n}', setCustom: 'My profiles', profileName: 'Name', addProfile: 'Add profile', deleteProfile: 'Delete', comboTitle: 'Shortcut on the scooter', comboHint: 'Do the steps in the listed order. Each input must follow the previous one within the pause set below. The same shortcut again goes back to the normal mode. With a fingerprint reader the shortcuts only work in master mode. The T6E display has no horn signal, so the horn cannot be used.', comboUsed: 'This shortcut is already used', profileDefault: 'Profile {n}', noProfiles: 'No own profiles yet. Add one to create your own settings with a shortcut.', profilesFull: 'All profile slots are in use', profileAdded: 'Profile added', profileDeleted: 'Profile deleted',
        stepMode: 'Mode button', stepMode1: 'Switch to mode 1', stepMode2: 'Switch to mode 2', stepMode3: 'Switch to mode 3', stepLeft: 'Left indicator', stepRight: 'Right indicator', stepLight: 'Headlight on or off', stepBrake: 'Brake lever', stepWalk: 'Walk button', stepThrottle: 'Full throttle', stepTimes: 'times', addStep: 'Add step', removeStep: 'Remove step', noSteps: 'No shortcut yet. Add steps in the order you want to press them.', comboTooShort: 'A shortcut needs at least {n} inputs in total. It is saved as soon as it is long enough.', comboTooLong: 'A shortcut can have at most {n} inputs in total', comboGap: 'Max pause between inputs', masterComboTitle: 'Shortcut for master modes', masterComboHint: 'Works without a fingerprint reader. Remove all steps to turn it off.',
    dashTicks: 'Show speed scale marks',
    cardDetails: 'Details', cardBar: 'Bar',
    appearance: 'Appearance', language: 'Language', themeTitle: 'Theme', themeHint: 'The colors are stored in this browser only and apply to the dashboard too.',
    presetPolice: 'Police', presetOled: 'OLED black', presetAmber: 'Amber', presetForest: 'Forest', presetDay: 'Daylight',
    colAccent: 'Accent', colLimit: 'Speed limit color', colBg: 'Background', colPanel: 'Cards', colText: 'Text',
    resetTheme: 'Reset colors',

    saveAll: 'Save to flash', savedState: 'All changes saved', unsavedState: 'Unsaved changes. Applied live, not stored yet.',
    savedToast: 'Saved to flash', saveFail: 'Saving failed. Check the connection.',
    applyFail: 'Could not apply the change. Check the connection.', loadFail: 'Could not load the settings. Reload the page.',

    dMode: 'Mode {n}', dMaster: 'Master {n}', dOff: 'Off', dZero: 'Zero start', dLocked: 'Locked', dFault: 'Fault',
    dBattery: 'Battery', dRange: 'Range', dPower: 'Power', dConsumption: 'Consumption', dMotor: 'Motor', dController: 'Controller',
    dWhLeft: '{n} Wh left', dNoBattery: 'No battery data', dBatA: '{n} A battery', dDuty: 'Duty {n} %', dLimit: 'Limit {n} °C',
    dVoltage: 'Voltage', dPhase: 'Phase current', dThrottle: 'Throttle', dPackTemp: 'Battery temp', dCells: 'Cell spread', dTop: 'Top speed', dCellRange: 'min {a} V, max {b} V',
    dOffline: 'No connection to the VCU', dIndicators: 'Indicators', dSpeed: 'Speed', dData: 'Vehicle data',
  },

  de: {
    linkConnecting: 'Verbinde', linkOk: 'Verbunden', linkLost: 'Keine Verbindung',
    openDashboard: 'Dashboard öffnen', settings: 'Einstellungen', fullscreen: 'Vollbild',
    tabStatus: 'Status', tabModes: 'Fahrmodi', tabFingerprint: 'Fingerabdruck', tabSystem: 'System',

    cardMotor: 'Motorcontroller', cardBattery: 'Akku', cardVehicle: 'Fahrzeug', cardSpeedCtl: 'Geschwindigkeitsregler',
    connection: 'Verbindung', speed: 'Geschwindigkeit', power: 'Leistung', batVoltage: 'Akkuspannung', batCurrent: 'Akkustrom',
    motorCurrent: 'Motorstrom', duty: 'Aussteuerung', motorTemp: 'Motortemperatur', ctrlTemp: 'Controllertemperatur',
    faultCode: 'Fehlercode', warnAt: 'Warnung ab {n}',
    bms: 'BMS', charge: 'Ladestand', energyLeft: 'Restenergie', consumption: 'Verbrauch', range: 'Geschätzte Reichweite',
    packVoltage: 'Packspannung', packCurrent: 'Packstrom', packTemp: 'Packtemperatur',
    displayLink: 'Displayverbindung', driveMode: 'Fahrmodus', masterMode: 'Mastermodus', zeroOverride: 'Zero Start erzwungen',
    locked: 'Gesperrt', throttle: 'Gas', brake: 'Bremse', uptime: 'Laufzeit',
    currentTarget: 'Sollstrom', pErr: 'P-Fehler', iErr: 'I-Fehler', dErr: 'D-Fehler',
    connected: 'Verbunden', notConnected: 'Nicht verbunden', notAvailable: 'Nicht verfügbar',
    noDisplayData: 'Keine Daten vom Display', yes: 'Ja', no: 'Nein', off: 'Aus', pulled: 'Gezogen', released: 'Losgelassen',
    uptimeValue: '{h} Std {m} Min',

    modesHint: 'Änderungen wirken sofort. Mit In Flash speichern bleiben sie nach einem Neustart erhalten. Die Grenzen von VESC und Hardware nicht überschreiten.',
    setNormal: 'Normale Modi', setMaster: 'Mastermodi', modeN: 'Modus {n}', masterModeN: 'Mastermodus {n}',
    maxCurrent: 'Max. Strom', maxSpeed: 'Max. Geschwindigkeit',
    currentThrottle: 'Strom-Gasmodus', currentThrottleHint: 'An: Das Gas bestimmt den Motorstrom. Aus: Das Gas bestimmt die Zielgeschwindigkeit.',
    zeroStart: 'Zero Start', zeroStartHint: 'An: Der Roller fährt aus dem Stand ohne Anschieben los.',
    stock: 'Stock', stockTitle: 'Diesen Modus auf das Verhalten des Originalcontrollers setzen', stockDone: 'Modus {n} auf Stock gesetzt',
    regenTitle: 'Rekuperation',
    brakeRegen: 'Bremsstrom Rekuperation', brakeRegenHint: 'Strom, solange der Bremshebel gezogen ist.',
    offRegen: 'Rekuperation bei losgelassenem Gas', offRegenHint: 'Strom, sobald das Gas losgelassen wird. 0 schaltet die Schubrekuperation aus.',
    brakeRamp: 'Bremsrampe', brakeRampHint: 'Wie schnell der Bremsstrom aufgebaut wird. 0 wirkt sofort.',
    tuning: 'Reglerabstimmung', iLimit: 'I-Limit (nicht gespeichert)', iLimitNeg: 'I-Limit negativ (nicht gespeichert)',

    fpReader: 'Leser', fpNone: 'Kein Fingerabdruckleser angeschlossen',
    fpInfo: 'Slots 0 bis 9 haben Master-Rechte. Alle anderen Slots sind normale Nutzer.',
    fpSlot: 'Slot', fpAdd: 'Finger hinzufügen', fpDelete: 'Finger löschen', fpClear: 'Alle Finger löschen', fpClearConfirm: 'Nochmal drücken zum Löschen',
    fpAddToast: 'Finger auf den Leser legen', fpDeleteToast: 'Finger gelöscht', fpClearToast: 'Alle Finger gelöscht',
    fpFail: 'Fingerabdruck-Befehl fehlgeschlagen',
    fp_enroll_start: 'Anlernen startet...', fp_enroll_first: 'Finger auflegen', fp_enroll_remove: 'Finger entfernen',
    fp_enroll_second: 'Finger erneut auflegen', fp_enroll_processing: 'Verarbeite', fp_enroll_success: 'Finger erfolgreich hinzugefügt',
    fp_enroll_error: 'Fehler beim Anlernen. Erneut versuchen', fp_last: 'Letzter Finger: {n}', fp_nofinger: 'Kein Finger',
    fp_comm: 'Kommunikationsfehler', fp_unknown: 'Unbekannter Finger', fp_imaging: 'Bildfehler', fp_error: 'Unbekannter Fehler: {n}',

    wifiExisting: 'Vorhandenes WLAN', wifiExistingText: 'Die VCU verbindet sich beim Start mit diesem Netzwerk. Bei leerem Namen nutzt sie immer ihren eigenen Hotspot.',
    networkName: 'Netzwerkname', password: 'Passwort',
    wifiAp: 'Eigener Hotspot', wifiApText: 'Wird genutzt, wenn das Netzwerk oben leer oder nicht erreichbar ist.',
    hidden: 'Verstecktes Netzwerk', wifiSave: 'WLAN speichern', reboot: 'VCU neu starten',
    wifiSaved: 'WLAN gespeichert. VCU neu starten zum Übernehmen.', wifiSaveFail: 'WLAN-Einstellungen konnten nicht gespeichert werden',
    wifiPassShort: 'Das Hotspot-Passwort braucht mindestens 8 Zeichen', wifiLoadFail: 'WLAN-Einstellungen konnten nicht geladen werden',
    rebooting: 'Neustart. In einigen Sekunden neu verbinden.',
    firmware: 'Firmware', fwVersion: 'Version', fwEdition: 'Edition', fwBuild: 'Build', fwBasedOn: 'Basiert auf Upstream',
    fwUpdate: 'Firmware-Update', fwUpdateText: 'Eine neue firmware.bin per WLAN hochladen.', fwOpenUpdater: 'Updater öffnen',

    units: 'Geschwindigkeitseinheit',
    tabDash: 'Dashboard', dashLayout: 'Layout', dashDial: 'Größe des Tachos', sizeS: 'Klein', sizeM: 'Mittel', sizeL: 'Groß', dashCols: 'Spalten', colsAuto: 'Automatisch', dashTurn: 'Blinker anzeigen', dashCards: 'Karten', dashCardsHint: 'Karten ein- oder ausschalten und ihre Reihenfolge ändern. Das Layout gilt für dieses Gerät.', moveUp: 'Nach oben', moveDown: 'Nach unten', dashReset: 'Layout zurücksetzen',
    dMax: 'Max {n}', setCustom: 'Eigene Profile', profileName: 'Name', addProfile: 'Profil hinzufügen', deleteProfile: 'Löschen', comboTitle: 'Tastenkombination am Roller', comboHint: 'Die Schritte in der angezeigten Reihenfolge ausführen. Jede Eingabe muss innerhalb der unten eingestellten Pause auf die vorherige folgen. Dieselbe Kombination nochmal wechselt zurück zum normalen Modus. Mit Fingerabdruckleser funktionieren Kombinationen nur im Mastermodus. Das T6E-Display hat kein Hupen-Signal, deshalb ist die Hupe nicht nutzbar.', comboUsed: 'Diese Kombination ist schon vergeben', profileDefault: 'Profil {n}', noProfiles: 'Noch keine eigenen Profile. Füge eines hinzu, um eigene Einstellungen mit Kombination anzulegen.', profilesFull: 'Alle Profilplätze sind belegt', profileAdded: 'Profil hinzugefügt', profileDeleted: 'Profil gelöscht',
        stepMode: 'Modustaste', stepMode1: 'Auf Modus 1 schalten', stepMode2: 'Auf Modus 2 schalten', stepMode3: 'Auf Modus 3 schalten', stepLeft: 'Blinker links', stepRight: 'Blinker rechts', stepLight: 'Licht an oder aus', stepBrake: 'Bremshebel', stepWalk: 'Walk-Taste', stepThrottle: 'Vollgas', stepTimes: 'Mal', addStep: 'Schritt hinzufügen', removeStep: 'Schritt entfernen', noSteps: 'Noch keine Kombination. Füge Schritte in der Reihenfolge hinzu, in der du sie drücken willst.', comboTooShort: 'Eine Kombination braucht insgesamt mindestens {n} Eingaben. Sie wird gespeichert, sobald sie lang genug ist.', comboTooLong: 'Eine Kombination darf insgesamt höchstens {n} Eingaben haben', comboGap: 'Max. Pause zwischen Eingaben', masterComboTitle: 'Kombination für Mastermodi', masterComboHint: 'Funktioniert ohne Fingerabdruckleser. Alle Schritte entfernen schaltet sie aus.',
    dashTicks: 'Skala mit Geschwindigkeitsstrichen anzeigen',
    cardDetails: 'Zusatzinfo', cardBar: 'Leiste',
    appearance: 'Darstellung', language: 'Sprache', themeTitle: 'Farbschema', themeHint: 'Die Farben werden nur in diesem Browser gespeichert und gelten auch für das Dashboard.',
    presetPolice: 'Polizei', presetOled: 'OLED-Schwarz', presetAmber: 'Bernstein', presetForest: 'Wald', presetDay: 'Tageslicht',
    colAccent: 'Akzent', colLimit: 'Farbe für Tempolimit', colBg: 'Hintergrund', colPanel: 'Karten', colText: 'Text',
    resetTheme: 'Farben zurücksetzen',

    saveAll: 'In Flash speichern', savedState: 'Alle Änderungen gespeichert', unsavedState: 'Ungespeicherte Änderungen. Sofort aktiv, noch nicht gespeichert.',
    savedToast: 'In Flash gespeichert', saveFail: 'Speichern fehlgeschlagen. Verbindung prüfen.',
    applyFail: 'Änderung konnte nicht übernommen werden. Verbindung prüfen.', loadFail: 'Einstellungen konnten nicht geladen werden. Seite neu laden.',

    dMode: 'Modus {n}', dMaster: 'Master {n}', dOff: 'Aus', dZero: 'Zero Start', dLocked: 'Gesperrt', dFault: 'Fehler',
    dBattery: 'Akku', dRange: 'Reichweite', dPower: 'Leistung', dConsumption: 'Verbrauch', dMotor: 'Motor', dController: 'Controller',
    dWhLeft: '{n} Wh übrig', dNoBattery: 'Keine Akkudaten', dBatA: '{n} A Akku', dDuty: 'Aussteuerung {n} %', dLimit: 'Limit {n} °C',
    dVoltage: 'Spannung', dPhase: 'Phasenstrom', dThrottle: 'Gas', dPackTemp: 'Akkutemperatur', dCells: 'Zelldifferenz', dTop: 'Höchstgeschw.', dCellRange: 'min {a} V, max {b} V',
    dOffline: 'Keine Verbindung zur VCU', dIndicators: 'Blinker', dSpeed: 'Geschwindigkeit', dData: 'Fahrzeugdaten',
  },

  es: {
    linkConnecting: 'Conectando', linkOk: 'Conectado', linkLost: 'Sin conexión',
    openDashboard: 'Abrir panel', settings: 'Ajustes', fullscreen: 'Pantalla completa',
    tabStatus: 'Estado', tabModes: 'Modos de conducción', tabFingerprint: 'Huella', tabSystem: 'Sistema',

    cardMotor: 'Controlador del motor', cardBattery: 'Batería', cardVehicle: 'Vehículo', cardSpeedCtl: 'Regulador de velocidad',
    connection: 'Conexión', speed: 'Velocidad', power: 'Potencia', batVoltage: 'Tensión de batería', batCurrent: 'Corriente de batería',
    motorCurrent: 'Corriente del motor', duty: 'Ciclo de trabajo', motorTemp: 'Temperatura del motor', ctrlTemp: 'Temperatura del controlador',
    faultCode: 'Código de fallo', warnAt: 'aviso {n}',
    bms: 'BMS', charge: 'Carga', energyLeft: 'Energía restante', consumption: 'Consumo', range: 'Autonomía estimada',
    packVoltage: 'Tensión del pack', packCurrent: 'Corriente del pack', packTemp: 'Temperatura del pack',
    displayLink: 'Enlace con la pantalla', driveMode: 'Modo de conducción', masterMode: 'Modo maestro', zeroOverride: 'Arranque desde cero forzado',
    locked: 'Bloqueado', throttle: 'Acelerador', brake: 'Freno', uptime: 'Tiempo activo',
    currentTarget: 'Corriente objetivo', pErr: 'Error P', iErr: 'Error I', dErr: 'Error D',
    connected: 'Conectado', notConnected: 'No conectado', notAvailable: 'No disponible',
    noDisplayData: 'Sin datos de la pantalla', yes: 'Sí', no: 'No', off: 'Apagado', pulled: 'Accionado', released: 'Suelto',
    uptimeValue: '{h} h {m} min',

    modesHint: 'Los cambios se aplican al instante. Usa Guardar en flash para conservarlos tras reiniciar. No superes los límites del VESC ni del hardware.',
    setNormal: 'Modos normales', setMaster: 'Modos maestros', modeN: 'Modo {n}', masterModeN: 'Modo maestro {n}',
    maxCurrent: 'Corriente máx.', maxSpeed: 'Velocidad máx.',
    currentThrottle: 'Acelerador por corriente', currentThrottleHint: 'Activado: el acelerador fija la corriente del motor. Desactivado: fija la velocidad objetivo.',
    zeroStart: 'Arranque desde cero', zeroStartHint: 'Activado: el patinete arranca desde parado sin impulso.',
    stock: 'Original', stockTitle: 'Dejar este modo como el controlador original', stockDone: 'Modo {n} restablecido al original',
    regenTitle: 'Frenada regenerativa',
    brakeRegen: 'Corriente de regeneración al frenar', brakeRegenHint: 'Corriente aplicada mientras se acciona el freno.',
    offRegen: 'Regeneración sin acelerador', offRegenHint: 'Corriente aplicada al soltar el acelerador. 0 desactiva la regeneración.',
    brakeRamp: 'Rampa de frenada', brakeRampHint: 'Rapidez con la que sube la corriente de freno. 0 la aplica de golpe.',
    tuning: 'Ajuste del regulador', iLimit: 'Límite I (no se guarda)', iLimitNeg: 'Límite I negativo (no se guarda)',

    fpReader: 'Lector', fpNone: 'No hay lector de huellas conectado',
    fpInfo: 'Las posiciones 0 a 9 tienen permisos de maestro. El resto son usuarios normales.',
    fpSlot: 'Posición', fpAdd: 'Añadir huella', fpDelete: 'Borrar huella', fpClear: 'Borrar todas las huellas', fpClearConfirm: 'Pulsa otra vez para borrar todo',
    fpAddToast: 'Coloca el dedo en el lector', fpDeleteToast: 'Huella borrada', fpClearToast: 'Todas las huellas borradas',
    fpFail: 'Falló el comando de huella',
    fp_enroll_start: 'Iniciando registro...', fp_enroll_first: 'Coloca el dedo', fp_enroll_remove: 'Retira el dedo',
    fp_enroll_second: 'Coloca el dedo otra vez', fp_enroll_processing: 'Procesando', fp_enroll_success: 'Huella añadida correctamente',
    fp_enroll_error: 'Error durante el registro. Inténtalo de nuevo', fp_last: 'Última huella: {n}', fp_nofinger: 'Sin dedo',
    fp_comm: 'Error de comunicación', fp_unknown: 'Huella desconocida', fp_imaging: 'Error de imagen', fp_error: 'Error desconocido: {n}',

    wifiExisting: 'WiFi existente', wifiExistingText: 'La VCU se une a esta red al arrancar. Si dejas el nombre vacío usa siempre su propio punto de acceso.',
    networkName: 'Nombre de la red', password: 'Contraseña',
    wifiAp: 'Punto de acceso propio', wifiApText: 'Se usa cuando la red de arriba está vacía o no está disponible.',
    hidden: 'Red oculta', wifiSave: 'Guardar WiFi', reboot: 'Reiniciar VCU',
    wifiSaved: 'WiFi guardado. Reinicia la VCU para aplicarlo.', wifiSaveFail: 'No se pudo guardar el WiFi',
    wifiPassShort: 'La contraseña del punto de acceso necesita al menos 8 caracteres', wifiLoadFail: 'No se pudo cargar el WiFi',
    rebooting: 'Reiniciando. Vuelve a conectar en unos segundos.',
    firmware: 'Firmware', fwVersion: 'Versión', fwEdition: 'Edición', fwBuild: 'Compilación', fwBasedOn: 'Basado en upstream',
    fwUpdate: 'Actualización de firmware', fwUpdateText: 'Sube un nuevo firmware.bin por WiFi.', fwOpenUpdater: 'Abrir actualizador',

    units: 'Unidad de velocidad',
    tabDash: 'Panel', dashLayout: 'Diseño', dashDial: 'Tamaño del velocímetro', sizeS: 'Pequeño', sizeM: 'Mediano', sizeL: 'Grande', dashCols: 'Columnas', colsAuto: 'Automático', dashTurn: 'Mostrar intermitentes', dashCards: 'Tarjetas', dashCardsHint: 'Activa o desactiva tarjetas y cambia su orden. El diseño vale para este dispositivo.', moveUp: 'Subir', moveDown: 'Bajar', dashReset: 'Restablecer diseño',
    dMax: 'Máx. {n}', setCustom: 'Mis perfiles', profileName: 'Nombre', addProfile: 'Añadir perfil', deleteProfile: 'Borrar', comboTitle: 'Atajo en el patinete', comboHint: 'Haz los pasos en el orden indicado. Cada acción debe seguir a la anterior dentro de la pausa fijada abajo. El mismo atajo otra vez vuelve al modo normal. Con lector de huellas los atajos solo funcionan en modo maestro. La pantalla T6E no tiene señal de claxon, por eso no se puede usar.', comboUsed: 'Este atajo ya está en uso', profileDefault: 'Perfil {n}', noProfiles: 'Aún no hay perfiles propios. Añade uno para crear tus ajustes con un atajo.', profilesFull: 'Todos los espacios de perfil están ocupados', profileAdded: 'Perfil añadido', profileDeleted: 'Perfil borrado',
        stepMode: 'Botón de modo', stepMode1: 'Cambiar al modo 1', stepMode2: 'Cambiar al modo 2', stepMode3: 'Cambiar al modo 3', stepLeft: 'Intermitente izquierdo', stepRight: 'Intermitente derecho', stepLight: 'Luz encendida o apagada', stepBrake: 'Maneta de freno', stepWalk: 'Botón walk', stepThrottle: 'Acelerador a fondo', stepTimes: 'veces', addStep: 'Añadir paso', removeStep: 'Quitar paso', noSteps: 'Aún no hay atajo. Añade pasos en el orden en que los quieres pulsar.', comboTooShort: 'Un atajo necesita al menos {n} acciones en total. Se guarda en cuanto es lo bastante largo.', comboTooLong: 'Un atajo puede tener como máximo {n} acciones en total', comboGap: 'Pausa máx. entre acciones', masterComboTitle: 'Atajo para los modos maestros', masterComboHint: 'Funciona sin lector de huellas. Quita todos los pasos para desactivarlo.',
    dashTicks: 'Mostrar marcas de la escala de velocidad',
    cardDetails: 'Detalles', cardBar: 'Barra',
    appearance: 'Apariencia', language: 'Idioma', themeTitle: 'Tema', themeHint: 'Los colores se guardan solo en este navegador y también valen para el panel.',
    presetPolice: 'Policía', presetOled: 'Negro OLED', presetAmber: 'Ámbar', presetForest: 'Bosque', presetDay: 'Luz de día',
    colAccent: 'Acento', colLimit: 'Color del límite de velocidad', colBg: 'Fondo', colPanel: 'Tarjetas', colText: 'Texto',
    resetTheme: 'Restablecer colores',

    saveAll: 'Guardar en flash', savedState: 'Todos los cambios guardados', unsavedState: 'Cambios sin guardar. Activos ya, aún no almacenados.',
    savedToast: 'Guardado en flash', saveFail: 'Error al guardar. Revisa la conexión.',
    applyFail: 'No se pudo aplicar el cambio. Revisa la conexión.', loadFail: 'No se pudieron cargar los ajustes. Recarga la página.',

    dMode: 'Modo {n}', dMaster: 'Maestro {n}', dOff: 'Apagado', dZero: 'Arranque cero', dLocked: 'Bloqueado', dFault: 'Fallo',
    dBattery: 'Batería', dRange: 'Autonomía', dPower: 'Potencia', dConsumption: 'Consumo', dMotor: 'Motor', dController: 'Controlador',
    dWhLeft: 'Quedan {n} Wh', dNoBattery: 'Sin datos de batería', dBatA: '{n} A batería', dDuty: 'Ciclo {n} %', dLimit: 'Límite {n} °C',
    dVoltage: 'Tensión', dPhase: 'Corriente de fase', dThrottle: 'Acelerador', dPackTemp: 'Temp. batería', dCells: 'Dif. de celdas', dTop: 'Vel. máxima', dCellRange: 'mín {a} V, máx {b} V',
    dOffline: 'Sin conexión con la VCU', dIndicators: 'Intermitentes', dSpeed: 'Velocidad', dData: 'Datos del vehículo',
  },

  fr: {
    linkConnecting: 'Connexion', linkOk: 'Connecté', linkLost: 'Pas de connexion',
    openDashboard: 'Ouvrir le tableau de bord', settings: 'Réglages', fullscreen: 'Plein écran',
    tabStatus: 'État', tabModes: 'Modes de conduite', tabFingerprint: 'Empreinte', tabSystem: 'Système',

    cardMotor: 'Contrôleur moteur', cardBattery: 'Batterie', cardVehicle: 'Véhicule', cardSpeedCtl: 'Régulateur de vitesse',
    connection: 'Connexion', speed: 'Vitesse', power: 'Puissance', batVoltage: 'Tension batterie', batCurrent: 'Courant batterie',
    motorCurrent: 'Courant moteur', duty: 'Rapport cyclique', motorTemp: 'Température moteur', ctrlTemp: 'Température contrôleur',
    faultCode: 'Code défaut', warnAt: 'alerte {n}',
    bms: 'BMS', charge: 'Charge', energyLeft: 'Énergie restante', consumption: 'Consommation', range: 'Autonomie estimée',
    packVoltage: 'Tension du pack', packCurrent: 'Courant du pack', packTemp: 'Température du pack',
    displayLink: 'Liaison écran', driveMode: 'Mode de conduite', masterMode: 'Mode maître', zeroOverride: 'Démarrage à l\'arrêt forcé',
    locked: 'Verrouillé', throttle: 'Accélérateur', brake: 'Frein', uptime: 'Durée de fonctionnement',
    currentTarget: 'Courant cible', pErr: 'Erreur P', iErr: 'Erreur I', dErr: 'Erreur D',
    connected: 'Connecté', notConnected: 'Non connecté', notAvailable: 'Indisponible',
    noDisplayData: 'Aucune donnée de l\'écran', yes: 'Oui', no: 'Non', off: 'Éteint', pulled: 'Actionné', released: 'Relâché',
    uptimeValue: '{h} h {m} min',

    modesHint: 'Les changements s\'appliquent tout de suite. Utilisez Enregistrer en flash pour les garder après un redémarrage. Respectez les limites du VESC et du matériel.',
    setNormal: 'Modes normaux', setMaster: 'Modes maîtres', modeN: 'Mode {n}', masterModeN: 'Mode maître {n}',
    maxCurrent: 'Courant max.', maxSpeed: 'Vitesse max.',
    currentThrottle: 'Accélérateur en courant', currentThrottleHint: 'Activé : l\'accélérateur fixe le courant moteur. Désactivé : il fixe la vitesse cible.',
    zeroStart: 'Démarrage à l\'arrêt', zeroStartHint: 'Activé : la trottinette démarre à l\'arrêt sans élan.',
    stock: 'Origine', stockTitle: 'Remettre ce mode comme le contrôleur d\'origine', stockDone: 'Mode {n} remis à l\'origine',
    regenTitle: 'Freinage régénératif',
    brakeRegen: 'Courant de régénération au freinage', brakeRegenHint: 'Courant appliqué tant que le frein est actionné.',
    offRegen: 'Régénération sans accélérateur', offRegenHint: 'Courant appliqué quand l\'accélérateur est relâché. 0 désactive la régénération.',
    brakeRamp: 'Rampe de freinage', brakeRampHint: 'Vitesse de montée du courant de frein. 0 l\'applique d\'un coup.',
    tuning: 'Réglage du régulateur', iLimit: 'Limite I (non enregistrée)', iLimitNeg: 'Limite I négative (non enregistrée)',

    fpReader: 'Lecteur', fpNone: 'Aucun lecteur d\'empreinte connecté',
    fpInfo: 'Les emplacements 0 à 9 ont les droits maître. Les autres sont des utilisateurs normaux.',
    fpSlot: 'Emplacement', fpAdd: 'Ajouter un doigt', fpDelete: 'Supprimer un doigt', fpClear: 'Supprimer tous les doigts', fpClearConfirm: 'Appuyez à nouveau pour tout supprimer',
    fpAddToast: 'Posez le doigt sur le lecteur', fpDeleteToast: 'Doigt supprimé', fpClearToast: 'Tous les doigts supprimés',
    fpFail: 'La commande d\'empreinte a échoué',
    fp_enroll_start: 'Démarrage de l\'enregistrement...', fp_enroll_first: 'Posez le doigt', fp_enroll_remove: 'Retirez le doigt',
    fp_enroll_second: 'Posez à nouveau le doigt', fp_enroll_processing: 'Traitement', fp_enroll_success: 'Doigt ajouté avec succès',
    fp_enroll_error: 'Erreur pendant l\'enregistrement. Réessayez', fp_last: 'Dernier doigt : {n}', fp_nofinger: 'Aucun doigt',
    fp_comm: 'Erreur de communication', fp_unknown: 'Doigt inconnu', fp_imaging: 'Erreur d\'image', fp_error: 'Erreur inconnue : {n}',

    wifiExisting: 'WiFi existant', wifiExistingText: 'La VCU rejoint ce réseau au démarrage. Laissez le nom vide pour toujours utiliser son propre point d\'accès.',
    networkName: 'Nom du réseau', password: 'Mot de passe',
    wifiAp: 'Point d\'accès propre', wifiApText: 'Utilisé quand le réseau ci-dessus est vide ou injoignable.',
    hidden: 'Réseau masqué', wifiSave: 'Enregistrer le WiFi', reboot: 'Redémarrer la VCU',
    wifiSaved: 'WiFi enregistré. Redémarrez la VCU pour l\'appliquer.', wifiSaveFail: 'Échec de l\'enregistrement du WiFi',
    wifiPassShort: 'Le mot de passe du point d\'accès doit avoir au moins 8 caractères', wifiLoadFail: 'Impossible de charger le WiFi',
    rebooting: 'Redémarrage. Reconnectez-vous dans quelques secondes.',
    firmware: 'Firmware', fwVersion: 'Version', fwEdition: 'Édition', fwBuild: 'Build', fwBasedOn: 'Basé sur upstream',
    fwUpdate: 'Mise à jour du firmware', fwUpdateText: 'Envoyez un nouveau firmware.bin par WiFi.', fwOpenUpdater: 'Ouvrir l\'outil de mise à jour',

    units: 'Unité de vitesse',
    tabDash: 'Tableau de bord', dashLayout: 'Disposition', dashDial: 'Taille du compteur', sizeS: 'Petit', sizeM: 'Moyen', sizeL: 'Grand', dashCols: 'Colonnes', colsAuto: 'Automatique', dashTurn: 'Afficher les clignotants', dashCards: 'Cartes', dashCardsHint: 'Activez ou désactivez les cartes et changez leur ordre. La disposition vaut pour cet appareil.', moveUp: 'Monter', moveDown: 'Descendre', dashReset: 'Réinitialiser la disposition',
    dMax: 'Max {n}', setCustom: 'Mes profils', profileName: 'Nom', addProfile: 'Ajouter un profil', deleteProfile: 'Supprimer', comboTitle: 'Raccourci sur la trottinette', comboHint: 'Faites les étapes dans l\'ordre affiché. Chaque action doit suivre la précédente dans la pause réglée ci-dessous. Le même raccourci ramène au mode normal. Avec un lecteur d\'empreinte, les raccourcis ne fonctionnent qu\'en mode maître. L\'écran T6E n\'a pas de signal d\'avertisseur, il ne peut donc pas être utilisé.', comboUsed: 'Ce raccourci est déjà utilisé', profileDefault: 'Profil {n}', noProfiles: 'Aucun profil personnel. Ajoutez-en un pour créer vos réglages avec un raccourci.', profilesFull: 'Tous les emplacements de profil sont utilisés', profileAdded: 'Profil ajouté', profileDeleted: 'Profil supprimé',
        stepMode: 'Bouton de mode', stepMode1: 'Passer au mode 1', stepMode2: 'Passer au mode 2', stepMode3: 'Passer au mode 3', stepLeft: 'Clignotant gauche', stepRight: 'Clignotant droit', stepLight: 'Feu allumé ou éteint', stepBrake: 'Levier de frein', stepWalk: 'Bouton walk', stepThrottle: 'Pleine accélération', stepTimes: 'fois', addStep: 'Ajouter une étape', removeStep: 'Retirer l\'étape', noSteps: 'Aucun raccourci. Ajoutez les étapes dans l\'ordre où vous voulez les actionner.', comboTooShort: 'Un raccourci demande au moins {n} actions au total. Il est enregistré dès qu\'il est assez long.', comboTooLong: 'Un raccourci peut avoir au plus {n} actions au total', comboGap: 'Pause max. entre les actions', masterComboTitle: 'Raccourci pour les modes maîtres', masterComboHint: 'Fonctionne sans lecteur d\'empreinte. Retirez toutes les étapes pour le désactiver.',
    dashTicks: 'Afficher les graduations de vitesse',
    cardDetails: 'Détails', cardBar: 'Barre',
    appearance: 'Apparence', language: 'Langue', themeTitle: 'Thème', themeHint: 'Les couleurs sont enregistrées uniquement dans ce navigateur et valent aussi pour le tableau de bord.',
    presetPolice: 'Police', presetOled: 'Noir OLED', presetAmber: 'Ambre', presetForest: 'Forêt', presetDay: 'Plein jour',
    colAccent: 'Accent', colLimit: 'Couleur de la limite de vitesse', colBg: 'Arrière-plan', colPanel: 'Cartes', colText: 'Texte',
    resetTheme: 'Réinitialiser les couleurs',

    saveAll: 'Enregistrer en flash', savedState: 'Toutes les modifications sont enregistrées', unsavedState: 'Modifications non enregistrées. Actives, mais pas encore stockées.',
    savedToast: 'Enregistré en flash', saveFail: 'Échec de l\'enregistrement. Vérifiez la connexion.',
    applyFail: 'Impossible d\'appliquer la modification. Vérifiez la connexion.', loadFail: 'Impossible de charger les réglages. Rechargez la page.',

    dMode: 'Mode {n}', dMaster: 'Maître {n}', dOff: 'Éteint', dZero: 'Départ arrêté', dLocked: 'Verrouillé', dFault: 'Défaut',
    dBattery: 'Batterie', dRange: 'Autonomie', dPower: 'Puissance', dConsumption: 'Consommation', dMotor: 'Moteur', dController: 'Contrôleur',
    dWhLeft: '{n} Wh restants', dNoBattery: 'Pas de données batterie', dBatA: '{n} A batterie', dDuty: 'Cycle {n} %', dLimit: 'Limite {n} °C',
    dVoltage: 'Tension', dPhase: 'Courant de phase', dThrottle: 'Accélérateur', dPackTemp: 'Temp. batterie', dCells: 'Écart cellules', dTop: 'Vitesse max', dCellRange: 'min {a} V, max {b} V',
    dOffline: 'Pas de connexion à la VCU', dIndicators: 'Clignotants', dSpeed: 'Vitesse', dData: 'Données du véhicule',
  },

  ru: {
    linkConnecting: 'Подключение', linkOk: 'Подключено', linkLost: 'Нет соединения',
    openDashboard: 'Открыть приборную панель', settings: 'Настройки', fullscreen: 'Во весь экран',
    tabStatus: 'Состояние', tabModes: 'Режимы езды', tabFingerprint: 'Отпечаток', tabSystem: 'Система',

    cardMotor: 'Контроллер мотора', cardBattery: 'Батарея', cardVehicle: 'Самокат', cardSpeedCtl: 'Регулятор скорости',
    connection: 'Связь', speed: 'Скорость', power: 'Мощность', batVoltage: 'Напряжение батареи', batCurrent: 'Ток батареи',
    motorCurrent: 'Ток мотора', duty: 'Скважность', motorTemp: 'Температура мотора', ctrlTemp: 'Температура контроллера',
    faultCode: 'Код ошибки', warnAt: 'предупр. {n}',
    bms: 'BMS', charge: 'Заряд', energyLeft: 'Остаток энергии', consumption: 'Расход', range: 'Запас хода',
    packVoltage: 'Напряжение сборки', packCurrent: 'Ток сборки', packTemp: 'Температура сборки',
    displayLink: 'Связь с дисплеем', driveMode: 'Режим езды', masterMode: 'Мастер-режим', zeroOverride: 'Старт с места принудительно',
    locked: 'Заблокирован', throttle: 'Газ', brake: 'Тормоз', uptime: 'Время работы',
    currentTarget: 'Целевой ток', pErr: 'Ошибка P', iErr: 'Ошибка I', dErr: 'Ошибка D',
    connected: 'Подключено', notConnected: 'Не подключено', notAvailable: 'Недоступно',
    noDisplayData: 'Нет данных от дисплея', yes: 'Да', no: 'Нет', off: 'Выкл.', pulled: 'Нажат', released: 'Отпущен',
    uptimeValue: '{h} ч {m} мин',

    modesHint: 'Изменения применяются сразу. Нажмите Сохранить во флеш, чтобы они остались после перезапуска. Не превышайте пределы VESC и оборудования.',
    setNormal: 'Обычные режимы', setMaster: 'Мастер-режимы', modeN: 'Режим {n}', masterModeN: 'Мастер-режим {n}',
    maxCurrent: 'Макс. ток', maxSpeed: 'Макс. скорость',
    currentThrottle: 'Газ по току', currentThrottleHint: 'Вкл.: газ задаёт ток мотора. Выкл.: газ задаёт целевую скорость.',
    zeroStart: 'Старт с места', zeroStartHint: 'Вкл.: самокат трогается с места без разгона ногой.',
    stock: 'Заводской', stockTitle: 'Вернуть этому режиму поведение оригинального контроллера', stockDone: 'Режим {n} возвращён к заводскому',
    regenTitle: 'Рекуперация',
    brakeRegen: 'Ток рекуперации при торможении', brakeRegenHint: 'Ток, пока нажат тормоз.',
    offRegen: 'Рекуперация без газа', offRegenHint: 'Ток при отпущенном газе. 0 отключает рекуперацию.',
    brakeRamp: 'Нарастание торможения', brakeRampHint: 'Как быстро растёт тормозной ток. 0 включает его сразу.',
    tuning: 'Настройка регулятора', iLimit: 'Предел I (не сохраняется)', iLimitNeg: 'Отрицательный предел I (не сохраняется)',

    fpReader: 'Считыватель', fpNone: 'Считыватель отпечатков не подключён',
    fpInfo: 'Ячейки 0-9 имеют права мастера. Остальные ячейки - обычные пользователи.',
    fpSlot: 'Ячейка', fpAdd: 'Добавить палец', fpDelete: 'Удалить палец', fpClear: 'Удалить все пальцы', fpClearConfirm: 'Нажмите ещё раз, чтобы удалить всё',
    fpAddToast: 'Приложите палец к считывателю', fpDeleteToast: 'Палец удалён', fpClearToast: 'Все пальцы удалены',
    fpFail: 'Команда отпечатка не выполнена',
    fp_enroll_start: 'Начало регистрации...', fp_enroll_first: 'Приложите палец', fp_enroll_remove: 'Уберите палец',
    fp_enroll_second: 'Приложите палец снова', fp_enroll_processing: 'Обработка', fp_enroll_success: 'Палец успешно добавлен',
    fp_enroll_error: 'Ошибка регистрации. Попробуйте ещё раз', fp_last: 'Последний палец: {n}', fp_nofinger: 'Нет пальца',
    fp_comm: 'Ошибка связи', fp_unknown: 'Неизвестный палец', fp_imaging: 'Ошибка изображения', fp_error: 'Неизвестная ошибка: {n}',

    wifiExisting: 'Существующая сеть WiFi', wifiExistingText: 'VCU подключается к этой сети при запуске. Оставьте имя пустым, чтобы всегда использовать собственную точку доступа.',
    networkName: 'Имя сети', password: 'Пароль',
    wifiAp: 'Собственная точка доступа', wifiApText: 'Используется, если сеть выше не указана или недоступна.',
    hidden: 'Скрытая сеть', wifiSave: 'Сохранить WiFi', reboot: 'Перезапустить VCU',
    wifiSaved: 'WiFi сохранён. Перезапустите VCU, чтобы применить.', wifiSaveFail: 'Не удалось сохранить настройки WiFi',
    wifiPassShort: 'Пароль точки доступа должен быть не короче 8 символов', wifiLoadFail: 'Не удалось загрузить настройки WiFi',
    rebooting: 'Перезапуск. Подключитесь снова через несколько секунд.',
    firmware: 'Прошивка', fwVersion: 'Версия', fwEdition: 'Редакция', fwBuild: 'Сборка', fwBasedOn: 'Основано на upstream',
    fwUpdate: 'Обновление прошивки', fwUpdateText: 'Загрузите новый firmware.bin по WiFi.', fwOpenUpdater: 'Открыть обновление',

    units: 'Единица скорости',
    tabDash: 'Панель', dashLayout: 'Расположение', dashDial: 'Размер спидометра', sizeS: 'Малый', sizeM: 'Средний', sizeL: 'Большой', dashCols: 'Колонки', colsAuto: 'Авто', dashTurn: 'Показывать поворотники', dashCards: 'Карточки', dashCardsHint: 'Включайте и выключайте карточки и меняйте их порядок. Расположение действует на этом устройстве.', moveUp: 'Выше', moveDown: 'Ниже', dashReset: 'Сбросить расположение',
    dMax: 'Макс. {n}', setCustom: 'Мои профили', profileName: 'Название', addProfile: 'Добавить профиль', deleteProfile: 'Удалить', comboTitle: 'Комбинация на самокате', comboHint: 'Выполняйте шаги в указанном порядке. Каждое действие должно следовать за предыдущим в пределах паузы, заданной ниже. Та же комбинация снова возвращает обычный режим. С считывателем отпечатков комбинации работают только в мастер-режиме. У дисплея T6E нет сигнала клаксона, поэтому его использовать нельзя.', comboUsed: 'Эта комбинация уже занята', profileDefault: 'Профиль {n}', noProfiles: 'Своих профилей пока нет. Добавьте профиль, чтобы создать свои настройки с комбинацией.', profilesFull: 'Все места для профилей заняты', profileAdded: 'Профиль добавлен', profileDeleted: 'Профиль удалён',
        stepMode: 'Кнопка режима', stepMode1: 'Переключить на режим 1', stepMode2: 'Переключить на режим 2', stepMode3: 'Переключить на режим 3', stepLeft: 'Левый поворотник', stepRight: 'Правый поворотник', stepLight: 'Свет вкл. или выкл.', stepBrake: 'Рычаг тормоза', stepWalk: 'Кнопка walk', stepThrottle: 'Полный газ', stepTimes: 'раз', addStep: 'Добавить шаг', removeStep: 'Убрать шаг', noSteps: 'Комбинации пока нет. Добавляйте шаги в том порядке, в котором будете их нажимать.', comboTooShort: 'В комбинации должно быть минимум {n} действий. Она сохранится, как только станет достаточно длинной.', comboTooLong: 'В комбинации может быть не более {n} действий', comboGap: 'Макс. пауза между действиями', masterComboTitle: 'Комбинация для мастер-режимов', masterComboHint: 'Работает без считывателя отпечатков. Уберите все шаги, чтобы отключить.',
    dashTicks: 'Показывать деления шкалы скорости',
    cardDetails: 'Детали', cardBar: 'Шкала',
    appearance: 'Оформление', language: 'Язык', themeTitle: 'Тема', themeHint: 'Цвета хранятся только в этом браузере и действуют и на приборной панели.',
    presetPolice: 'Полиция', presetOled: 'OLED чёрный', presetAmber: 'Янтарь', presetForest: 'Лес', presetDay: 'Дневная',
    colAccent: 'Акцент', colLimit: 'Цвет предела скорости', colBg: 'Фон', colPanel: 'Карточки', colText: 'Текст',
    resetTheme: 'Сбросить цвета',

    saveAll: 'Сохранить во флеш', savedState: 'Все изменения сохранены', unsavedState: 'Есть несохранённые изменения. Работают сразу, но не записаны.',
    savedToast: 'Сохранено во флеш', saveFail: 'Не удалось сохранить. Проверьте соединение.',
    applyFail: 'Не удалось применить изменение. Проверьте соединение.', loadFail: 'Не удалось загрузить настройки. Обновите страницу.',

    dMode: 'Режим {n}', dMaster: 'Мастер {n}', dOff: 'Выкл.', dZero: 'Старт с места', dLocked: 'Заблокирован', dFault: 'Ошибка',
    dBattery: 'Батарея', dRange: 'Запас хода', dPower: 'Мощность', dConsumption: 'Расход', dMotor: 'Мотор', dController: 'Контроллер',
    dWhLeft: 'Осталось {n} Вт·ч', dNoBattery: 'Нет данных батареи', dBatA: '{n} А батарея', dDuty: 'Скважн. {n} %', dLimit: 'Предел {n} °C',
    dVoltage: 'Напряжение', dPhase: 'Фазный ток', dThrottle: 'Газ', dPackTemp: 'Темп. батареи', dCells: 'Разброс ячеек', dTop: 'Макс. скорость', dCellRange: 'мин {a} В, макс {b} В',
    dOffline: 'Нет связи с VCU', dIndicators: 'Поворотники', dSpeed: 'Скорость', dData: 'Данные самоката',
  },

  zh: {
    linkConnecting: '连接中', linkOk: '已连接', linkLost: '无连接',
    openDashboard: '打开仪表盘', settings: '设置', fullscreen: '全屏',
    tabStatus: '状态', tabModes: '骑行模式', tabFingerprint: '指纹', tabSystem: '系统',

    cardMotor: '电机控制器', cardBattery: '电池', cardVehicle: '车辆', cardSpeedCtl: '速度控制器',
    connection: '连接', speed: '速度', power: '功率', batVoltage: '电池电压', batCurrent: '电池电流',
    motorCurrent: '电机电流', duty: '占空比', motorTemp: '电机温度', ctrlTemp: '控制器温度',
    faultCode: '故障代码', warnAt: '警告 {n}',
    bms: 'BMS', charge: '电量', energyLeft: '剩余能量', consumption: '能耗', range: '预计续航',
    packVoltage: '电池组电压', packCurrent: '电池组电流', packTemp: '电池组温度',
    displayLink: '显示屏连接', driveMode: '骑行模式', masterMode: '主模式', zeroOverride: '强制零启动',
    locked: '已锁定', throttle: '油门', brake: '刹车', uptime: '运行时间',
    currentTarget: '目标电流', pErr: 'P 误差', iErr: 'I 误差', dErr: 'D 误差',
    connected: '已连接', notConnected: '未连接', notAvailable: '不可用',
    noDisplayData: '显示屏无数据', yes: '是', no: '否', off: '关', pulled: '已按下', released: '已松开',
    uptimeValue: '{h} 小时 {m} 分钟',

    modesHint: '更改会立即生效。点击保存到闪存，重启后仍会保留。请勿超过 VESC 和硬件的限制。',
    setNormal: '普通模式', setMaster: '主模式组', modeN: '模式 {n}', masterModeN: '主模式 {n}',
    maxCurrent: '最大电流', maxSpeed: '最高速度',
    currentThrottle: '电流油门模式', currentThrottleHint: '开：油门决定电机电流。关：油门决定目标速度。',
    zeroStart: '零启动', zeroStartHint: '开：踏板车无需助力即可从静止起步。',
    stock: '原厂', stockTitle: '将此模式设为原厂控制器的行为', stockDone: '模式 {n} 已恢复为原厂设置',
    regenTitle: '能量回收制动',
    brakeRegen: '刹车回收电流', brakeRegenHint: '握住刹车时施加的电流。',
    offRegen: '松油门回收电流', offRegenHint: '松开油门时施加的电流。0 表示关闭滑行回收。',
    brakeRamp: '刹车斜率', brakeRampHint: '刹车电流的上升速度。0 表示立即施加。',
    tuning: '速度控制器调节', iLimit: 'I 限值（不保存）', iLimitNeg: 'I 负限值（不保存）',

    fpReader: '读取器', fpNone: '未连接指纹读取器',
    fpInfo: '槽位 0 到 9 拥有主权限，其他槽位为普通用户。',
    fpSlot: '槽位', fpAdd: '添加手指', fpDelete: '删除手指', fpClear: '清除所有手指', fpClearConfirm: '再按一次以全部清除',
    fpAddToast: '请将手指放在读取器上', fpDeleteToast: '手指已删除', fpClearToast: '所有手指已清除',
    fpFail: '指纹命令失败',
    fp_enroll_start: '开始录入...', fp_enroll_first: '请放上手指', fp_enroll_remove: '请移开手指',
    fp_enroll_second: '请再次放上手指', fp_enroll_processing: '处理中', fp_enroll_success: '手指添加成功',
    fp_enroll_error: '录入出错，请重试', fp_last: '上次手指：{n}', fp_nofinger: '无手指',
    fp_comm: '通信错误', fp_unknown: '未知手指', fp_imaging: '成像错误', fp_error: '未知错误：{n}',

    wifiExisting: '现有 WiFi', wifiExistingText: 'VCU 启动时会加入此网络。名称留空则始终使用自己的热点。',
    networkName: '网络名称', password: '密码',
    wifiAp: '自有热点', wifiApText: '当上面的网络为空或无法连接时使用。',
    hidden: '隐藏网络', wifiSave: '保存 WiFi', reboot: '重启 VCU',
    wifiSaved: 'WiFi 已保存。重启 VCU 后生效。', wifiSaveFail: '保存 WiFi 设置失败',
    wifiPassShort: '热点密码至少需要 8 个字符', wifiLoadFail: '无法加载 WiFi 设置',
    rebooting: '正在重启，请几秒后重新连接。',
    firmware: '固件', fwVersion: '版本', fwEdition: '版本类型', fwBuild: '构建', fwBasedOn: '基于上游版本',
    fwUpdate: '固件更新', fwUpdateText: '通过 WiFi 上传新的 firmware.bin。', fwOpenUpdater: '打开更新页',

    units: '速度单位',
    tabDash: '仪表盘', dashLayout: '布局', dashDial: '速度表大小', sizeS: '小', sizeM: '中', sizeL: '大', dashCols: '列数', colsAuto: '自动', dashTurn: '显示转向灯', dashCards: '卡片', dashCardsHint: '开关卡片并调整顺序。布局仅对本设备生效。', moveUp: '上移', moveDown: '下移', dashReset: '重置布局',
    dMax: '最高 {n}', setCustom: '我的配置', profileName: '名称', addProfile: '添加配置', deleteProfile: '删除', comboTitle: '车上快捷键', comboHint: '按列出的顺序操作。每次操作必须在下方设置的停顿时间内接上一次。再次使用同一快捷键可返回普通模式。使用指纹读取器时，快捷键仅在主模式下有效。T6E 显示屏没有喇叭信号，因此无法使用喇叭。', comboUsed: '该快捷键已被使用', profileDefault: '配置 {n}', noProfiles: '还没有自己的配置。添加一个即可用快捷键创建自定义设置。', profilesFull: '配置位已全部占用', profileAdded: '配置已添加', profileDeleted: '配置已删除',
        stepMode: '模式键', stepMode1: '切换到模式 1', stepMode2: '切换到模式 2', stepMode3: '切换到模式 3', stepLeft: '左转向灯', stepRight: '右转向灯', stepLight: '开关大灯', stepBrake: '刹车把', stepWalk: '助推键', stepThrottle: '油门全开', stepTimes: '次', addStep: '添加步骤', removeStep: '移除步骤', noSteps: '还没有快捷键。按你想操作的顺序添加步骤。', comboTooShort: '快捷键至少需要共 {n} 次操作，达到长度后会自动保存。', comboTooLong: '快捷键最多共 {n} 次操作', comboGap: '操作之间的最长停顿', masterComboTitle: '主模式快捷键', masterComboHint: '无指纹读取器时有效。移除所有步骤即可关闭。',
    dashTicks: '显示速度刻度',
    cardDetails: '详情', cardBar: '进度条',
    appearance: '外观', language: '语言', themeTitle: '主题', themeHint: '颜色仅保存在此浏览器中，同样适用于仪表盘。',
    presetPolice: '警用', presetOled: 'OLED 黑', presetAmber: '琥珀', presetForest: '森林', presetDay: '日间',
    colAccent: '强调色', colLimit: '限速颜色', colBg: '背景', colPanel: '卡片', colText: '文字',
    resetTheme: '重置颜色',

    saveAll: '保存到闪存', savedState: '所有更改已保存', unsavedState: '有未保存的更改。已即时生效，尚未存储。',
    savedToast: '已保存到闪存', saveFail: '保存失败，请检查连接。',
    applyFail: '无法应用更改，请检查连接。', loadFail: '无法加载设置，请刷新页面。',

    dMode: '模式 {n}', dMaster: '主 {n}', dOff: '关', dZero: '零启动', dLocked: '已锁定', dFault: '故障',
    dBattery: '电池', dRange: '续航', dPower: '功率', dConsumption: '能耗', dMotor: '电机', dController: '控制器',
    dWhLeft: '剩余 {n} Wh', dNoBattery: '无电池数据', dBatA: '电池 {n} A', dDuty: '占空比 {n} %', dLimit: '上限 {n} °C',
    dVoltage: '电压', dPhase: '相电流', dThrottle: '油门', dPackTemp: '电池温度', dCells: '电芯压差', dTop: '最高速度', dCellRange: '最低 {a} V，最高 {b} V',
    dOffline: '与 VCU 无连接', dIndicators: '转向灯', dSpeed: '速度', dData: '车辆数据',
  },
};

/* ---------- Engine ---------- */

function detectLang() {
  const saved = lsGet('lang');
  if (saved && I18N[saved]) return saved;
  const nav = (navigator.language || 'en').slice(0, 2).toLowerCase();
  return I18N[nav] ? nav : 'en';
}

let currentLang = detectLang();

function t(key, vars) {
  let s = (I18N[currentLang] && I18N[currentLang][key]) || I18N.en[key] || key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split('{' + k + '}').join(v);
  return s;
}

function applyI18n(root = document) {
  document.documentElement.lang = currentLang;
  root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); });
  root.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
}

/* Switches the language, updates the static text and tells the page to redraw its dynamic text. */
function setLang(lang) {
  if (!I18N[lang]) return;
  currentLang = lang;
  lsSet('lang', lang);
  applyI18n();
  document.dispatchEvent(new CustomEvent('langchange'));
}

/* Translates a fingerprint status code from the VCU (for example "last:3"). */
function fpText(code) {
  if (!code) return '';
  const [name, arg] = code.split(':');
  const key = 'fp_' + name;
  return I18N.en[key] ? t(key, { n: arg }) : code;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => applyI18n());
} else {
  applyI18n();
}
