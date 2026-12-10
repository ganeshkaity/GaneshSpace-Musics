#!/usr/bin/env node
/**
 * Automates Android TWA setup for GaneshSpace Music using @bubblewrap/cli:
 *   1. Generates/reads local release keystore and extracts SHA-256 fingerprint.
 *   2. Updates public/.well-known/assetlinks.json with your packageId + SHA-256.
 *   3. Renders android-twa/twa-manifest.json for your HTTPS production domain.
 *   4. Generates the Android Gradle wrapper project via Bubblewrap and injects
 *      media/background notification permissions into AndroidManifest.xml.
 *   5. Optionally compiles app-release-signed.apk + app-release-bundle.aab (--build).
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const TWA_DIR = __dirname;

const KEYSTORE_PATH = path.join(TWA_DIR, 'android.keystore');
const KEY_ALIAS = 'ganeshspace';
const ASSETLINKS_PATH = path.join(ROOT_DIR, 'public', '.well-known', 'assetlinks.json');
const TEMPLATE_PATH = path.join(TWA_DIR, 'twa-manifest.template.json');
const MANIFEST_OUT_PATH = path.join(TWA_DIR, 'twa-manifest.json');
const ANDROID_MANIFEST_PATH = path.join(TWA_DIR, 'app', 'src', 'main', 'AndroidManifest.xml');

const REQUIRED_PERMISSIONS = [
  'android.permission.INTERNET',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.WAKE_LOCK',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
];

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const eqIdx = token.indexOf('=');
    if (eqIdx > 2) {
      args[token.slice(2, eqIdx)] = token.slice(eqIdx + 1);
    } else {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        args[key] = next;
        i += 1;
      } else {
        args[key] = true;
      }
    }
  }
  return args;
}

function printHelp() {
  console.log(`
GaneshSpace Music - Android TWA Setup

Usage:
  npm run twa:setup -- --domain https://your-domain.com [--package com.ganeshspace.musics] [--build]

Options:
  --domain <url>          Deployed HTTPS URL of GaneshSpace Music (required)
  --package <id>          Android applicationId (default: com.ganeshspace.musics)
  --store-pass <pass>     Keystore password if creating/unlocking keystore (default: ganeshspace123)
  --key-pass <pass>       Key password (default: same as --store-pass)
  --skip-bubblewrap       Only update keystore, assetlinks.json, and twa-manifest.json
  --build                 Also build app-release-signed.apk and app-release-bundle.aab
  --help                  Show this help message
`);
}

function resolveToolingEnv() {
  const env = { ...process.env };
  const bubblewrapJdkDir = path.join(os.homedir(), '.bubblewrap', 'jdk');
  if (!env.JAVA_HOME && fs.existsSync(bubblewrapJdkDir)) {
    const entries = fs.readdirSync(bubblewrapJdkDir).filter((d) => d.startsWith('jdk'));
    if (entries.length > 0) {
      env.JAVA_HOME = path.join(bubblewrapJdkDir, entries[0]);
      env.PATH = `${path.join(env.JAVA_HOME, 'bin')}${path.delimiter}${env.PATH || ''}`;
    }
  }

  const winSdk = path.join(env.LOCALAPPDATA || '', 'Android', 'Sdk');
  if ((!env.ANDROID_HOME || !fs.existsSync(path.join(env.ANDROID_HOME, 'build-tools'))) && winSdk && fs.existsSync(winSdk)) {
    env.ANDROID_HOME = winSdk;
    env.ANDROID_SDK_ROOT = winSdk;
  }
  return env;
}

function findJdkBinary(env, binName) {
  const exeName = process.platform === 'win32' ? `${binName}.exe` : binName;
  if (env.JAVA_HOME) {
    const candidate = path.join(env.JAVA_HOME, 'bin', exeName);
    if (fs.existsSync(candidate)) return candidate;
  }
  return exeName;
}

function findApkSignerJar(env) {
  const sdkCandidates = [
    env.ANDROID_HOME,
    env.ANDROID_SDK_ROOT,
    path.join(env.LOCALAPPDATA || '', 'Android', 'Sdk'),
  ].filter(Boolean);
  for (const sdkRoot of sdkCandidates) {
    const buildToolsDir = path.join(sdkRoot, 'build-tools');
    if (!fs.existsSync(buildToolsDir)) continue;
    const versions = fs.readdirSync(buildToolsDir).sort().reverse();
    for (const ver of versions) {
      const jar = path.join(buildToolsDir, ver, 'lib', 'apksigner.jar');
      if (fs.existsSync(jar)) return jar;
    }
  }
  return null;
}

function signAndroidArtifacts(env, storePass, keyPass) {
  const javaBin = findJdkBinary(env, 'java');
  const jarsignerBin = findJdkBinary(env, 'jarsigner');
  const apksignerJar = findApkSignerJar(env);

  const alignedApk = path.join(TWA_DIR, 'app-release-unsigned-aligned.apk');
  const signedApk = path.join(TWA_DIR, 'app-release-signed.apk');
  const unsignedAab = path.join(TWA_DIR, 'app', 'build', 'outputs', 'bundle', 'release', 'app-release.aab');
  const signedAab = path.join(TWA_DIR, 'app-release-bundle.aab');

  if (fs.existsSync(alignedApk) && apksignerJar) {
    console.log('[TWA] Signing aligned APK -> android-twa/app-release-signed.apk');
    runOrFail(
      javaBin,
      [
        '-Xmx1024M',
        '-Xss1m',
        '-jar',
        apksignerJar,
        'sign',
        '--ks',
        KEYSTORE_PATH,
        '--ks-key-alias',
        KEY_ALIAS,
        '--ks-pass',
        `pass:${storePass}`,
        '--key-pass',
        `pass:${keyPass}`,
        '--out',
        signedApk,
        alignedApk,
      ],
      { cwd: TWA_DIR, env }
    );
  }

  if (fs.existsSync(unsignedAab)) {
    console.log('[TWA] Signing App Bundle -> android-twa/app-release-bundle.aab');
    fs.copyFileSync(unsignedAab, signedAab);
    runOrFail(
      jarsignerBin,
      [
        '-sigalg',
        'SHA256withRSA',
        '-digestalg',
        'SHA-256',
        '-keystore',
        KEYSTORE_PATH,
        '-storepass',
        storePass,
        '-keypass',
        keyPass,
        signedAab,
        KEY_ALIAS,
      ],
      { cwd: TWA_DIR, env }
    );
  }
}

function runOrFail(cmd, cmdArgs, options = {}) {
  const isBatchScript = process.platform === 'win32' && /\.(cmd|bat)$/i.test(cmd);
  const res = spawnSync(cmd, cmdArgs, {
    stdio: 'inherit',
    shell: isBatchScript,
    ...options,
  });
  if (res.status !== 0) {
    process.exit(res.status || 1);
  }
}

function ensureKeystoreAndGetSha256(keytoolBin, storePass, keyPass, env) {
  if (!fs.existsSync(KEYSTORE_PATH)) {
    console.log('[TWA] Generating release signing keystore at android-twa/android.keystore...');
    runOrFail(
      keytoolBin,
      [
        '-genkeypair',
        '-v',
        '-keystore',
        KEYSTORE_PATH,
        '-alias',
        KEY_ALIAS,
        '-keyalg',
        'RSA',
        '-keysize',
        '2048',
        '-validity',
        '10000',
        '-storepass',
        storePass,
        '-keypass',
        keyPass,
        '-dname',
        'CN=GaneshSpace Music, OU=Mobile, O=GaneshSpace, L=India, S=WB, C=IN',
      ],
      { env }
    );
  }

  const inspect = spawnSync(
    keytoolBin,
    ['-list', '-v', '-keystore', KEYSTORE_PATH, '-alias', KEY_ALIAS, '-storepass', storePass],
    { encoding: 'utf8', env }
  );
  if (inspect.status !== 0) {
    console.error(inspect.stderr || inspect.stdout || 'Failed to read SHA-256 fingerprint via keytool.');
    process.exit(1);
  }
  const match = inspect.stdout.match(/SHA256:\s*([0-9A-Fa-f:]+)/);
  if (!match) {
    console.error('Could not find SHA256 fingerprint in keytool output.');
    process.exit(1);
  }
  return match[1].toUpperCase();
}

function updateAssetLinks(packageId, sha256) {
  let records = [];
  if (fs.existsSync(ASSETLINKS_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(ASSETLINKS_PATH, 'utf8'));
      if (Array.isArray(parsed)) records = parsed;
    } catch {}
  }

  const existingFingerprints = (records[0]?.target?.sha256_cert_fingerprints || []).filter(
    (fp) => fp && !fp.includes('REPLACE_WITH_YOUR')
  );
  const mergedFingerprints = Array.from(new Set([sha256, ...existingFingerprints]));

  const nextJson = [
    {
      relation: ['delegate_permission/common.handle_all_urls', 'delegate_permission/common.get_login_creds'],
      target: {
        namespace: 'android_app',
        package_name: packageId,
        sha256_cert_fingerprints: mergedFingerprints,
      },
    },
  ];

  fs.mkdirSync(path.dirname(ASSETLINKS_PATH), { recursive: true });
  fs.writeFileSync(ASSETLINKS_PATH, `${JSON.stringify(nextJson, null, 2)}\n`, 'utf8');
  console.log(`[TWA] Updated ${path.relative(ROOT_DIR, ASSETLINKS_PATH)} with SHA-256 ${sha256}`);
}

function patchAndroidManifestPermissions() {
  if (!fs.existsSync(ANDROID_MANIFEST_PATH)) return;
  let xml = fs.readFileSync(ANDROID_MANIFEST_PATH, 'utf8');
  const missing = REQUIRED_PERMISSIONS.filter((perm) => !xml.includes(`android:name="${perm}"`));
  if (missing.length === 0) return;

  const permTags = missing
    .map((perm) => `    <uses-permission android:name="${perm}" />`)
    .join('\n');

  xml = xml.replace(/(<application\b)/, `${permTags}\n\n    $1`);
  fs.writeFileSync(ANDROID_MANIFEST_PATH, xml, 'utf8');
  console.log(`[TWA] Added ${missing.length} permissions to app/src/main/AndroidManifest.xml`);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }

  const rawDomain = String(args.domain || process.env.TWA_DOMAIN || '').trim();
  if (!rawDomain) {
    printHelp();
    console.error('Error: --domain is required (example: --domain https://music.ganeshspace.com)');
    process.exit(1);
  }

  const normalizedUrl = rawDomain.startsWith('http://') || rawDomain.startsWith('https://')
    ? rawDomain
    : `https://${rawDomain}`;
  const parsed = new URL(normalizedUrl);
  if (parsed.protocol !== 'https:' && !args['allow-http']) {
    console.error('Error: Production TWA domains must use HTTPS.');
    process.exit(1);
  }

  const host = parsed.host;
  const packageId = String(args.package || 'com.ganeshspace.musics').trim();
  const env = resolveToolingEnv();
  const keytoolBin = findJdkBinary(env, 'keytool');
  const storePass = String(args['store-pass'] || process.env.TWA_KEYSTORE_PASS || 'ganeshspace123');
  const keyPass = String(args['key-pass'] || storePass);
  env.BUBBLEWRAP_KEYSTORE_PASSWORD = storePass;
  env.BUBBLEWRAP_KEY_PASSWORD = keyPass;
  const sha256 = ensureKeystoreAndGetSha256(keytoolBin, storePass, keyPass, env);

  updateAssetLinks(packageId, sha256);

  const templateRaw = fs.readFileSync(TEMPLATE_PATH, 'utf8').replaceAll('REPLACE_DOMAIN', host);
  const manifestObj = JSON.parse(templateRaw);
  manifestObj.packageId = packageId;
  manifestObj.host = host;
  manifestObj.fingerprints = [{ name: KEY_ALIAS, value: sha256 }];
  fs.writeFileSync(MANIFEST_OUT_PATH, `${JSON.stringify(manifestObj, null, 2)}\n`, 'utf8');
  console.log('[TWA] Generated android-twa/twa-manifest.json');

  if (args['skip-bubblewrap']) return;

  const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  console.log('[TWA] Generating Android Gradle project via Bubblewrap...');
  runOrFail(
    npxCmd,
    ['--yes', '@bubblewrap/cli', 'update', '--skipVersionUpgrade', '--manifest', 'twa-manifest.json'],
    { cwd: TWA_DIR, env }
  );

  patchAndroidManifestPermissions();

  if (args.build) {
    console.log('[TWA] Building APK and Play Store AAB...');
    const buildCmdArgs = ['--yes', '@bubblewrap/cli', 'build', '--skipSigning'];
    if (args['skip-pwa-validation']) buildCmdArgs.push('--skipPwaValidation');
    runOrFail(npxCmd, buildCmdArgs, { cwd: TWA_DIR, env });
    signAndroidArtifacts(env, storePass, keyPass);
  }
}

main();
