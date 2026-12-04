// Packages the launcher and branding without model provisioning or a task driver.
const { resolve } = require("node:path");
const { configurePerUserMsi } = require("./scripts/configurePerUserMsi.cjs");
module.exports = {
  packagerConfig: {
    icon: "resources/icon",
    asar: true,
    executableName: "jinav",
    extraResource: [
      "resources/licenses",
      "resources/icon.png",
      "resources/icon.ico",
      "THIRD_PARTY_NOTICES.md",
    ],
    ignore: [
      /^\/src/,
      /^\/evidence/,
      /^\/scripts/,
      /^\/node_modules/,
      /^\/resources/,
      /^\/out/,
      /^\/\.git/,
      /^\/managed-model\.json$/,
      /^\/team-test-credential\.bin$/,
      /^\/\.env(?:\.|$)/,
    ],
  },
  makers: [
    {
      name: "@electron-forge/maker-zip",
      platforms: ["win32", "darwin", "linux"],
    },
    ...(process.env.JINAV_BUILD_MSI === "1"
      ? [
          {
            name: "@electron-forge/maker-wix",
            platforms: ["win32"],
            config: {
              manufacturer: "jinav",
              name: "jinav",
              exe: "jinav.exe",
              description: "jinav desktop launcher",
              appUserModelId: "com.jinav.desktop",
              upgradeCode: "6cfb3ff2-1713-46ad-b501-e3df7fbcabf8",
              defaultInstallMode: "perUser",
              features: false,
              ui: { chooseDirectory: true },
              autoRun: false,
              shortcutFolderName: "jinav",
              shortcutName: "jinav",
              programFilesFolderName: "jinav",
              icon: resolve(__dirname, "resources/icon.ico"),
              beforeCreate: (creator) => {
                configurePerUserMsi(creator);
                creator.wixTemplate = creator.wixTemplate.replace(
                  "{{ApplicationName}} (Machine - MSI)",
                  "{{ApplicationName}}",
                );
                creator.wixTemplate = creator.wixTemplate.replaceAll(
                  'Target="[APPLICATIONROOTDIRECTORY]{{ApplicationBinary}}.exe"',
                  'Target="[APPLICATIONROOTDIRECTORY]{{ApplicationBinary}}.exe" Arguments="--settings"',
                );
              },
            },
          },
        ]
      : []),
  ],
};
