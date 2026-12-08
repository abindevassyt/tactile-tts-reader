import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.tactilereader.app",
  appName: "Tactile Reader",
  webDir: "out",
  server: {
    androidScheme: "https",
  },
};

export default config;
