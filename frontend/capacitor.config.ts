import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.tactilereader.app",
  appName: "FolioWave",
  webDir: "out",
  server: {
    androidScheme: "https",
  },
};

export default config;
