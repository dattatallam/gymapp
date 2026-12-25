# Stillroom on a personal iPhone

This target uses Capacitor 8.7.2, Swift Package Manager and Xcode 26. It targets physical arm64 iPhones on iOS 17 or newer. The minimum is a project choice for the existing Tailwind 4 and browser features. The proposed identifier is `com.dattatallam.gymapp`. AltStore can adjust identifiers during signing. Use the same Apple account and identifier for upgrades.

## What runs where

The existing Next.js application stays intact. Its [Server Actions and dynamic routes prevent a complete static export](https://nextjs.org/docs/app/guides/static-exports). The iPhone bundle uses the shared React components, Tailwind styles, workout logic, media and Supabase client directly. Its build substitutes a local image component and a client for the Lotus action. No server URL, development server, service worker, admin UI or Node runtime is required on the phone.

The phone needs internet for login, workout history, logging, coaching and remote fonts. The existing Supabase project, account function and row-level security remain in use. Signing in with the same account gives access to the same saved workouts. Browser sessions, local chat and unsaved plans do not transfer into the new app. Keep a copy of anything stored only on the device before uninstalling.

## Deploy mobile coaching once

This step is separate from the IPA build. Use the existing Supabase project and confirm you have access. The function name is `lotus-mobile`. Check for any unrelated function using that name before deployment. The deploy command creates or replaces only this function. Do not reset the database, apply migrations or redeploy the existing account function.

From the repository root in PowerShell, use Node from `.mise.toml` and the [Supabase CLI](https://supabase.com/docs/guides/functions/deploy).

```powershell
Push-Location mobile
corepack pnpm@10.34.3 install --ignore-workspace --frozen-lockfile
node backend.mjs
Pop-Location
supabase login
supabase projects list
supabase functions deploy lotus-mobile --project-ref YOUR_EXISTING_PROJECT_REF
```

Match the public project reference to `projectId` in `utils/supabase/info.tsx`. The generated `supabase/functions/lotus-mobile/index.ts` is intentionally ignored. Rebuild and redeploy when the coach logic changes. The function validates the caller with Supabase Auth before running the shared Lotus action. It uses the platform-provided URL and anonymous key. The client only contains the project's public client configuration. Never put an Apple password, signing key, private Supabase key or service-role credential into this repository or workflow.

If Lotus fails, check the deployment and the user's session. Verify the project's gateway supports your user JWTs. Check account login and workout storage separately. No live backend changes are made by the build.

## Build and download

1. Make sure the source changes, `mobile/` and `.github/workflows/ios-build.yml` are on the repository's default branch, `main`. The generated native project and compiled assets are ignored.
2. Open [Personal iPhone IPA](https://github.com/dattatallam/gymapp/actions/workflows/ios-build.yml) in Actions. Select **Run workflow**, choose **main**, then confirm. Only a manual dispatch on a public repository runs this job. It uses a [standard GitHub-hosted macOS runner](https://docs.github.com/en/billing/concepts/product-billing/github-actions). There is no third-party build service or automatic build on push. A public repository's artifacts can be downloaded by people with read access. Leave private repositories private.
3. Wait for the green build. Under **Artifacts**, download **Stillroom-iPhone-unsigned** within three days. Extract the outer GitHub ZIP and keep **Stillroom.ipa** intact. The run log prints its SHA-256 checksum. Copy the IPA into Files on the iPhone.
4. If the job fails, open the first failed step. No IPA is uploaded unless the physical platform, architecture, bundle identifier, assets and archive checks pass.

For a local Mac with Xcode 26 selected, run the frozen install above in `mobile/`, then `node prepare.mjs` and `bash package-ipa.sh`. Output is `mobile/dist/Stillroom.ipa`. Windows can run the preparation step only. Make durable project changes in the config and scripts because clean builds recreate `mobile/ios`. The icon and launch images are derived from the existing lotus artwork.

## Install with AltStore Classic on Windows

1. Follow the [official Windows instructions](https://faq.altstore.io/altstore-classic/how-to-install-altstore-windows) to install iTunes and AltServer. Connect the unlocked iPhone over USB, trust the computer and enable Wi-Fi sync.
2. Use AltServer's tray menu to install AltStore Classic on your phone with your free Apple account. Trust your developer profile under **Settings > General > VPN & Device Management** and enable **Settings > Privacy & Security > Developer Mode**. Restart and confirm if prompted.
3. Keep AltServer running with USB connected or both devices on the same Wi-Fi. In AltStore Classic open **My Apps**, tap **+**, and select **Stillroom.ipa**. AltStore signs and installs the app. An unsigned IPA cannot launch directly from Files.
4. Refresh from **My Apps** before the seven-day free signing period expires. Free accounts have a three-app active limit including AltStore. See [AltStore's refresh guide](https://faq.altstore.io/altstore-classic/your-altstore).

## Device acceptance checks

Open the installed app, check the icon and splash, rotate the phone and focus the keyboard. Sign in with an existing account, verify saved history, and check that a session survives closing and reopening when Remember me is enabled. Test a routine, Lotus text chat, microphone and speech permission prompts, voice replies, file selection and a photo attachment. Test denial of permissions and confirm text chat remains usable. Logging a workout saves a real record, so only log a workout you intend to keep. No App Store submission or paid Apple membership is part of this process.
