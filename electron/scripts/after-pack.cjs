const fs = require('node:fs');
const path = require('node:path');

/**
 * Embeds the multi-resolution application icon and version metadata directly
 * into the packaged Windows executable via rcedit (bypassing winCodeSign).
 */
module.exports = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') {
    return;
  }

  const exeName = `${context.packager.appInfo.productFilename}.exe`;
  const exePath = path.join(context.appOutDir, exeName);
  const iconPath = path.resolve(__dirname, '..', 'assets', 'icon.ico');

  if (!fs.existsSync(exePath)) {
    throw new Error(`[after-pack] Executable not found: ${exePath}`);
  }
  if (!fs.existsSync(iconPath)) {
    throw new Error(`[after-pack] Icon not found: ${iconPath}`);
  }

  const rceditMod = await import('rcedit');
  const rcedit = rceditMod.rcedit || rceditMod.default;
  if (typeof rcedit !== 'function') {
    throw new Error('[after-pack] Failed to resolve rcedit function export');
  }

  const version = context.packager.appInfo.version;
  const productName = context.packager.appInfo.productName;

  await rcedit(exePath, {
    icon: iconPath,
    'file-version': version,
    'product-version': version,
    'version-string': {
      ProductName: productName,
      FileDescription: productName,
    },
  });

  console.log(`[after-pack] Embedded icon.ico into ${exePath}`);
};
