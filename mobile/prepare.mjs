import './build.mjs'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import plist from 'plist'
import sharp from 'sharp'

const cap = (...args) => execFileSync(process.execPath, ['node_modules/@capacitor/cli/bin/capacitor', ...args], {
  stdio: 'inherit', env: { ...process.env, CAPACITOR_TELEMETRY_DISABLED: '1' },
})
if (!existsSync('ios')) cap('add', 'ios', '--packagemanager', 'SPM')
cap('sync', 'ios')
const app = 'ios/App/App'
const settings = JSON.parse(await readFile(app + '/capacitor.config.json', 'utf8'))
assert(settings.packageClassList.includes('SpeechRecognition'))
assert(!settings.server)
assert.equal(settings.plugins.SystemBars.hidden, true)

// The iOS 26 scroll edge can draw a system-colored wash over the app's backdrop.
const delegatePath = app + '/AppDelegate.swift'
const delegate = (await readFile(delegatePath, 'utf8'))
  .replace(/import Capacitor\r?\n(?!import WebKit)/, 'import Capacitor\nimport WebKit\n')
  .replace('        // Override point for customization after application launch.', `        window?.overrideUserInterfaceStyle = .dark
        if #available(iOS 26.0, *), let controller = window?.rootViewController as? CAPBridgeViewController {
            controller.loadViewIfNeeded()
            controller.webView?.scrollView.topEdgeEffect.isHidden = true
        }`)
assert(delegate.includes('topEdgeEffect.isHidden = true'))
await writeFile(delegatePath, delegate)
const project = app + '.xcodeproj/project.pbxproj'
const pbx = (await readFile(project, 'utf8'))
  .replaceAll(/IPHONEOS_DEPLOYMENT_TARGET = [\d.]+;/g, 'IPHONEOS_DEPLOYMENT_TARGET = 17.0;')
  .replaceAll('TARGETED_DEVICE_FAMILY = "1,2";', 'TARGETED_DEVICE_FAMILY = 1;')
assert(pbx.includes('IPHONEOS_DEPLOYMENT_TARGET = 17.0;'))
assert(pbx.includes('TARGETED_DEVICE_FAMILY = 1;'))
assert(pbx.includes('PRODUCT_BUNDLE_IDENTIFIER = ' + settings.appId + ';'))
await writeFile(project, pbx)

const file = app + '/Info.plist'
const info = plist.parse(await readFile(file, 'utf8'))
Object.assign(info, {
  NSMicrophoneUsageDescription: 'Use your microphone when you talk to Lotus.',
  NSSpeechRecognitionUsageDescription: 'Transcribe your voice into a message for Lotus.',
  NSCameraUsageDescription: 'Take a photo to attach to your Lotus conversation.',
  NSPhotoLibraryUsageDescription: 'Choose a photo to attach to your Lotus conversation.',
  UIRequiredDeviceCapabilities: ['arm64'],
  UIUserInterfaceStyle: 'Dark',
  UIStatusBarHidden: true,
})
delete info.UIStatusBarStyle
await writeFile(file, plist.build(info))

// Use the same lotus as the welcome animation. The launch storyboard uses aspect fill.
async function artwork(set, size, width) {
  const path = app + '/Assets.xcassets/' + set + '/'
  const { images } = JSON.parse(await readFile(path + 'Contents.json', 'utf8'))
  const mark = await sharp('../public/intro/lotus.svg').resize({ width }).png().toBuffer()
  const png = await sharp({ create: { width: size, height: size, channels: 3, background: settings.backgroundColor } })
    .composite([{ input: mark, gravity: 'center' }]).png().toBuffer()
  const rgb = await sharp(png).removeAlpha().png().toBuffer()
  assert.equal((await sharp(rgb).metadata()).hasAlpha, false)
  await Promise.all(images.map(({ filename }) => writeFile(path + filename, rgb)))
}
await artwork('AppIcon.appiconset', 1024, 900)
await artwork('Splash.imageset', 2732, 920)
console.log('Prepared physical-device Xcode project for', settings.appId)
