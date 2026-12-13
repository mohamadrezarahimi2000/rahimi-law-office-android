const { withProjectBuildGradle, withAppBuildGradle, withAndroidManifest } = require("@expo/config-plugins");

function withVakilTimeBilling(config) {
  config = withProjectBuildGradle(config, (config) => {
    const marker = "maven { url 'https://jitpack.io' }";
    if (!config.modResults.contents.includes(marker)) {
      config.modResults.contents = config.modResults.contents.replace(
        /allprojects\\s*\\{\\s*repositories\\s*\\{/,
        (match) => match + "\\n        " + marker
      );
    }
    return config;
  });

  config = withAppBuildGradle(config, (config) => {
    const dependency = 'implementation "com.github.cafebazaar.Poolakey:poolakey:2.3.0"';
    if (!config.modResults.contents.includes("com.github.cafebazaar.Poolakey:poolakey")) {
      config.modResults.contents = config.modResults.contents.replace(
        /dependencies\\s*\\{/,
        (match) => match + "\\n    " + dependency
      );
    }
    return config;
  });

  config = withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    manifest.queries = manifest.queries || [];
    const queryPackages = manifest.queries[0]?.package || [];
    if (!queryPackages.some((item) => item.$?.["android:name"] === "com.farsitel.bazaar")) {
      manifest.queries[0] = manifest.queries[0] || {};
      manifest.queries[0].package = queryPackages;
      manifest.queries[0].package.push({ $: { "android:name": "com.farsitel.bazaar" } });
    }
    return config;
  });

  return config;
}

module.exports = withVakilTimeBilling;
