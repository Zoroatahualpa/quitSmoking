import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.smokefree.app',
  appName: 'SmokeFree',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    LocalNotifications: {
      // Icono del aviso: android/app/src/main/res/drawable/ic_stat_smokefree.xml
      smallIcon: 'ic_stat_smokefree',
      iconColor: '#10b981',
    },
  },
  android: {
    backgroundColor: '#09090b',
    allowMixedContent: false,
    captureInput: true,
    // true mientras pruebas: permite ver errores desde chrome://inspect en tu PC.
    // Ponlo en false antes de repartir la app a otras personas.
    webContentsDebuggingEnabled: true,
  },
};

export default config;
