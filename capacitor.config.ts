const config = {
  appId: 'com.anshapps.netbank',
  appName: 'OBSIDIAN X',
  webDir: 'dist',
  backgroundColor: '#050609',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#050609',
    allowMixedContent: false,
  },
  plugins: {
    SplashScreen: {
      backgroundColor: '#050609',
      launchAutoHide: true,
      showSpinner: false,
    },
    StatusBar: {
      overlaysWebView: true,
      style: 'DARK',
      backgroundColor: '#050609',
    },
  },
};

export default config;
