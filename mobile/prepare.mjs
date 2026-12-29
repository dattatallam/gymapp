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
assert(settings.packageClassList.includes('KeyboardPlugin'))
assert.equal(settings.plugins.Keyboard.resize, 'none')

// Capacitor creates a new window in SceneDelegate after the launch storyboard.
// Both entry points must use the same full-screen controller.
const scenePath = app + '/SceneDelegate.swift'
const scene = (await readFile(scenePath, 'utf8')).replace(
  'window?.rootViewController = CAPBridgeViewController()',
  'window?.rootViewController = StillroomViewController()'
)
assert(scene.includes('window?.rootViewController = StillroomViewController()'))
const delegatePath = app + '/AppDelegate.swift'
const delegate = (await readFile(delegatePath, 'utf8'))
  .replace(/import Capacitor\r?\n(?!import WebKit)/, 'import Capacitor\nimport WebKit\n')
  .replace(/\nfinal class StillroomViewController: CAPBridgeViewController \{[\s\S]*?\n\}/, '').trimEnd()
const controller = `

final class StillroomViewController: CAPBridgeViewController {
    override var prefersStatusBarHidden: Bool { true }

    override func viewDidLoad() {
        super.viewDidLoad()
        overrideUserInterfaceStyle = .dark
        if #available(iOS 26.0, *) {
            webView?.scrollView.topEdgeEffect.isHidden = true
            webView?.scrollView.bottomEdgeEffect.isHidden = true
        }
    }
}
`
const storyboardPath = app + '/Base.lproj/Main.storyboard'
const storyboard = (await readFile(storyboardPath, 'utf8')).replace(
  'customClass="CAPBridgeViewController" customModule="Capacitor"',
  'customClass="StillroomViewController" customModule="App" customModuleProvider="target"'
)
assert(storyboard.includes('customClass="StillroomViewController"'))
await Promise.all([
  writeFile(scenePath, scene),
  writeFile(delegatePath, delegate + controller),
  writeFile(storyboardPath, storyboard),
])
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
  UIViewControllerBasedStatusBarAppearance: true,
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
