const { AndroidConfig, withGradleProperties } = require("expo/config-plugins");

const DEFAULT_ARCHITECTURES = ["arm64-v8a"];

/**
 * Configures Android Gradle's `reactNativeArchitectures` property so native
 * modules and ndk.abiFilters only build/package the requested ABIs.
 */
function withAndroidArchitectures(config, props = {}) {
  const raw = props?.architectures ?? DEFAULT_ARCHITECTURES;
  if (!Array.isArray(raw)) {
    throw new Error(
      "withAndroidArchitectures: `architectures` must be an array of ABI strings."
    );
  }

  const architectures = raw
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter((item) => item.length > 0);

  if (architectures.length === 0 || architectures.length !== raw.length) {
    throw new Error(
      "withAndroidArchitectures: `architectures` must be a non-empty array of non-empty strings."
    );
  }

  return withGradleProperties(config, (modConfig) => {
    modConfig.modResults =
      AndroidConfig.BuildProperties.updateAndroidBuildProperty(
        modConfig.modResults,
        "reactNativeArchitectures",
        architectures.join(",")
      );
    return modConfig;
  });
}

module.exports = withAndroidArchitectures;
